using System;
using System.Linq;
using Microsoft.Extensions.Caching.Memory;

namespace Faysal.Helpers;

public static class AbuCartCache
{
    public sealed record Summary(int ItemCount, decimal OrderTotal);

    private static readonly MemoryCache Cache = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private static readonly object[] Gates = Enumerable.Range(0, 64).Select(_ => new object()).ToArray();

    internal static object Gate(int userId) => Gates[(int)((uint)userId % (uint)Gates.Length)];

    public static Summary Get()
    {
        int userId = WebSecurity.CurrentUserId;

        lock (Gate(userId))
        {
            if (userId > 0 && Cache.TryGetValue<Summary>(userId, out var cached) && cached != null)
                return cached;

            using var db = Database.Open("faysal");
            const string sqlSelect = @"
                SELECT
                    (SELECT COUNT(serial) FROM dbo.Cart WHERE u_id=@0) AS item_count,
                    COALESCE((SELECT TOP (1) order_total FROM dbo.CartSettings
                              WHERE u_id=@0 ORDER BY id DESC), 0) AS order_total;";

            var row = db.QuerySingle(sqlSelect, userId);
            var summary = new Summary((int)row.item_count, (decimal)row.order_total);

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