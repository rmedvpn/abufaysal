using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Extensions.Caching.Memory;

namespace Faysal.Helpers;

public static class AbuUserCache
{
    public sealed class Customer
    {
        public string? MemberNick { get; init; }
        public string? WanumMask { get; init; }
        public string? EmailMask { get; init; }
        public string? TelegramMask { get; init; }
    }

    public sealed class SavedAddress
    {
        public int Id { get; init; }
        public string? Nickname { get; init; }
        public string? DisplayAddress { get; init; }
        public string? Notes { get; init; }
        public bool? IsDefault { get; init; }
        public DateTime? LastActive { get; init; }
    }

    public sealed record Snapshot(Customer? Profile, IReadOnlyList<SavedAddress> Addresses)
    {
        public SavedAddress? FindAddress(int addressId) =>
            Addresses.FirstOrDefault(address => address.Id == addressId);
    }

    private static readonly Snapshot Empty = new(null, Array.Empty<SavedAddress>());
    private static readonly MemoryCache Cache = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private static readonly object[] Gates = Enumerable.Range(0, 64).Select(_ => new object()).ToArray();

    private static object Gate(int userId) => Gates[userId % Gates.Length];

    public static Snapshot GetCurrent()
    {
        int userId = WebSecurity.CurrentUserId;
        if (userId <= 0)
            return Empty;

        lock (Gate(userId))
        {
            if (Cache.TryGetValue<Snapshot>(userId, out var cached) && cached != null)
                return cached;

            using var db = Database.Open("faysal");
            var profile = db.QuerySingleOrDefault<Customer>(@"
                SELECT member_nick AS MemberNick, wanum_mask AS WanumMask,
                       email_mask AS EmailMask, tlg_mask AS TelegramMask
                FROM dbo.Users WHERE u_id=@0", userId);

            var addresses = db.Query<SavedAddress>(@"
                SELECT id AS Id, address_nick AS Nickname, disp_address AS DisplayAddress,
                       address_notes AS Notes, is_default AS IsDefault, last_active AS LastActive
                FROM dbo.Addresses WHERE u_id=@0 AND is_active=1", userId);

            var snapshot = new Snapshot(profile, Array.AsReadOnly(addresses.ToArray()));
            Cache.Set(userId, snapshot, new MemoryCacheEntryOptions
            {
                Size = 1
            });
            return snapshot;
        }
    }

    internal static void Invalidate(int userId)
    {
        if (userId <= 0)
            return;

        lock (Gate(userId))
            Cache.Remove(userId);
    }
}
