using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Data.Common;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Faysal.Helpers;

public static class OrderOptionsCache
{
    private const string PropertyName = "OrderOptionsJson";

    private static readonly object CacheLock = new();
    private static readonly TimeSpan RefreshInterval = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan RetryInterval = TimeSpan.FromSeconds(5);

    private static ILogger _logger = NullLogger.Instance;
    private static OrderOptionsSnapshot? _snapshot;
    private static string? _loadedJson;
    private static DateTimeOffset _nextCheckUtc;

    public static void Configure(ILogger logger)
    {
        _logger = logger;

        try
        {
            var options = Get();

            logger.LogInformation(
                "Loaded order options into memory. Quantity {QuantityCount}, strain {StrainCount}, " +
                "potency {PotencyCount}, mixture {MixtureCount}, paper {PaperCount}.",
                options.QuantityOptions.Count,
                options.StrainOptions.Count,
                options.PotencyOptions.Count,
                options.MixtureOptions.Count,
                options.PaperOptions.Count);
        }
        catch (Exception ex) when (IsLoadFailure(ex))
        {
            logger.LogError(ex, "Could not load OrderOptionsJson at startup.");
        }
    }

    public static OrderOptionsSnapshot Get()
    {
        lock (CacheLock)
        {
            if (_snapshot != null && DateTimeOffset.UtcNow < _nextCheckUtc)
                return _snapshot;

            try
            {
                string json = ReadJson();

                if (_snapshot == null ||
                    !string.Equals(json, _loadedJson, StringComparison.Ordinal))
                {
                    _snapshot = CreateSnapshot(json);
                    _loadedJson = json;
                }

                _nextCheckUtc = DateTimeOffset.UtcNow.Add(RefreshInterval);
                return _snapshot;
            }
            catch (Exception ex) when (_snapshot != null && IsLoadFailure(ex))
            {
                _nextCheckUtc = DateTimeOffset.UtcNow.Add(RetryInterval);
                _logger.LogWarning(ex, "Could not refresh OrderOptionsJson. Using the previous snapshot.");
                return _snapshot!;
            }
        }
    }

    private static string ReadJson()
    {
        using var db = Database.Open("faysal");

        string? json = db.QuerySingleOrDefault<string?>(
            "SELECT MaxPropertyValue FROM dbo.AppProperties WHERE propertyName=@0",
            PropertyName);

        if (string.IsNullOrWhiteSpace(json))
            throw new InvalidOperationException("OrderOptionsJson has not been published.");

        return json;
    }


    private static IReadOnlyDictionary<int, T> IndexById<T>(
        T[]? options,
        Func<T, int> getId,
        string groupName) where T : class
    {
        if (options == null)
            throw new JsonException($"Missing option group '{groupName}'.");

        var index = new Dictionary<int, T>(options.Length);

        foreach (var option in options)
        {
            if (option == null)
                throw new JsonException($"Null option in '{groupName}'.");

            int id = getId(option);

            if (id <= 0 || !index.TryAdd(id, option))
                throw new JsonException($"Invalid or duplicate ID {id} in '{groupName}'.");
        }

        return new ReadOnlyDictionary<int, T>(index);
    }

    private static bool IsLoadFailure(Exception ex)
    {
        return ex is DbException || ex is JsonException || ex is InvalidOperationException;
    }

    private sealed record OrderOptionsDocument(
    int schemaVersion,
    QuantityOption[]? quantityOptions,
    StrainOption[]? strainOptions,
    PotencyOption[]? potencyOptions,
    MixtureOption[]? mixtureOptions,
    PaperOption[]? paperOptions,
    PaperColor[]? paperColors);

    private static OrderOptionsSnapshot CreateSnapshot(string json)
    {
        var document = JsonSerializer.Deserialize<OrderOptionsDocument>(json);

        if (document == null || document.schemaVersion != 1)
            throw new JsonException("Unsupported OrderOptionsJson schema version.");

        return new OrderOptionsSnapshot(
            IndexById(document.quantityOptions, option => option.id, "quantityOptions"),
            IndexById(document.strainOptions, option => option.id, "strainOptions"),
            IndexById(document.potencyOptions, option => option.id, "potencyOptions"),
            IndexById(document.mixtureOptions, option => option.id, "mixtureOptions"),
            IndexById(document.paperOptions, option => option.id, "paperOptions"),
            IndexById(document.paperColors ?? Array.Empty<PaperColor>(), color => color.id, "paperColors"));
    }
}