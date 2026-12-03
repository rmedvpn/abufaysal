using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.AspNetCore.Http;

namespace Faysal.Helpers;

public static class AbuCartCache
{
    public sealed record Summary(int ItemCount, decimal OrderTotal)
    {
        public IReadOnlyDictionary<string, long> CatalogQuantities { get; init; } =
            new ReadOnlyDictionary<string, long>(new Dictionary<string, long>());
    }

    internal const string CatalogQuantitiesSql = @"
        SELECT
            JSON_VALUE(snapshot.payload, '$.kind') AS kind,
            JSON_VALUE(snapshot.payload, '$.id') AS id,
            SUM(CONVERT(bigint, c.quanOfPackages)) AS quantity
        FROM dbo.Cart AS c
        CROSS APPLY (VALUES (
            CASE WHEN ISJSON(c.CatalogItemJson) = 1 THEN c.CatalogItemJson END
        )) AS snapshot(payload)
        WHERE c.u_id = @catalogUserId AND c.quanOfPackages > 0
          AND JSON_VALUE(snapshot.payload, '$.kind') IN (N'product', N'bundle')
          AND TRY_CONVERT(int, JSON_VALUE(snapshot.payload, '$.id')) > 0
        GROUP BY JSON_VALUE(snapshot.payload, '$.kind'), JSON_VALUE(snapshot.payload, '$.id')
        FOR JSON PATH";

    public sealed record CatalogQuantity(string kind, string id, long quantity);

    internal static Summary CreateSummary(int itemCount, decimal orderTotal, string? json)
    {
        var quantities = new Dictionary<string, long>(StringComparer.Ordinal);
        foreach (var item in JsonSerializer.Deserialize<CatalogQuantity[]>(json ?? "[]") ?? Array.Empty<CatalogQuantity>())
        {
            quantities[item.kind + ":" + item.id] = item.quantity;
        }

        return new Summary(itemCount, orderTotal)
        {
            CatalogQuantities = new ReadOnlyDictionary<string, long>(quantities)
        };
    }

    private static readonly MemoryCache Cache = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private static readonly object[] Gates = Enumerable.Range(0, 64).Select(_ => new object()).ToArray();

    internal static object Gate(int userId) => Gates[(int)((uint)userId % (uint)Gates.Length)];

    public static Summary Get()
    {
        var context = AppFunctions.GetHttpContext();
        int userId = context == null ? WebSecurity.CurrentUserId : AbuGuestCart.Owner(context);
        if (userId == 0)
            return new Summary(0, 0);

        lock (Gate(userId))
        {
            if (userId > 0 && Cache.TryGetValue<Summary>(userId, out var cached) && cached != null)
                return cached;

            using var db = Database.Open("faysal");
            const string sqlSelect = @"
                DECLARE @catalogUserId int = @0;
                SELECT
                    (SELECT COUNT(serial) FROM dbo.Cart WHERE u_id=@0) AS item_count,
                    COALESCE((SELECT TOP (1) order_total FROM dbo.CartSettings
                              WHERE u_id=@0 ORDER BY id DESC), 0) AS order_total,
                    (" + CatalogQuantitiesSql + @") AS catalog_quantities;";

            var row = db.QuerySingle(sqlSelect, userId);
            var summary = CreateSummary((int)row.item_count, (decimal)row.order_total, (string?)row.catalog_quantities);

            Publish(userId, summary);
            return summary;
        }
    }

    internal static void Publish(int userId, Summary summary)
    {
        if (userId > 0)
            Cache.Set(userId, summary, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(30)
            });
    }

    internal static void Invalidate(int userId)
    {
        if (userId > 0)
            Cache.Remove(userId);
    }
}