using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading;
using Microsoft.Extensions.Logging;
namespace Faysal.Helpers;

public static class ProductCatalogCache
{
    private static CatalogSnapshot _current = new(
        Array.Empty<JsonElement>(),
        Array.Empty<JsonElement>());

    public static CatalogSnapshot Current => Volatile.Read(ref _current);

    public static void Configure(ILogger logger)
    {
        try
        {
            Load();

            var catalog = Current;
            logger.LogInformation(
                "Loaded {ProductCount} products and {BundleCount} bundles into memory.",
                catalog.Products.Count,
                catalog.Bundles.Count);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Could not load ProductCatalogJson at startup.");
        }
    }
    public static void Load()
    {
        using var db = Database.Open("faysal");

        string? json = db.QuerySingleOrDefault<string?>(
            "SELECT MaxPropertyValue FROM dbo.AppProperties WHERE propertyName=@0",
            "ProductCatalogJson");

        if (string.IsNullOrWhiteSpace(json))
            throw new InvalidOperationException("ProductCatalogJson has not been published.");

        using var document = JsonDocument.Parse(json);
        var catalog = document.RootElement;

        if (catalog.GetProperty("schema_version").GetInt32() != 1)
            throw new InvalidOperationException("Unsupported product catalog schema version.");

        var snapshot = new CatalogSnapshot(
            ReadArray(catalog, "products"),
            ReadArray(catalog, "bundles"));

        Volatile.Write(ref _current, snapshot);
    }

    private static IReadOnlyList<JsonElement> ReadArray(JsonElement catalog, string name)
    {
        var items = new List<JsonElement>();

        foreach (var item in catalog.GetProperty(name).EnumerateArray())
            items.Add(item.Clone());

        return items.AsReadOnly();
    }

    public sealed record CatalogSnapshot(
        IReadOnlyList<JsonElement> Products,
        IReadOnlyList<JsonElement> Bundles);
}