using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Caching.Memory;

namespace Faysal.Helpers;

public static class AbuSessionState
{
    private sealed class Entry
    {
        public Entry(int version) => Version = version;
        public int Version { get; }
        public DateTimeOffset NextActivityUtc { get; set; }
    }
    private static readonly MemoryCache Cache = new(new MemoryCacheOptions { SizeLimit = 2000 });
    private static readonly object[] Gates = Enumerable.Range(0, 64).Select(_ => new object()).ToArray();
    private static object Gate(int userId) => Gates[(int)((uint)userId % (uint)Gates.Length)];

    public static bool Accept(int userId, int claimVersion, ILogger logger, bool recordActivity)
    {
        lock (Gate(userId))
        {
            using var db = Database.Open("faysal");
            if (!Cache.TryGetValue<Entry>(userId, out var entry) || entry == null)
            {
                int? version = db.QuerySingleOrDefault<int?>(
                    "SELECT SessionVersion FROM dbo.UserProfile WHERE UserId=@0 AND IsBlocked=0", userId);
                if (!version.HasValue)
                    return false;

                entry = new Entry(version.Value);
                Cache.Set(userId, entry, new MemoryCacheEntryOptions { Size = 1 });
            }

            if (claimVersion != entry.Version)
                return false;

            if (recordActivity && DateTimeOffset.UtcNow >= entry.NextActivityUtc)
            {
                entry.NextActivityUtc = DateTimeOffset.UtcNow.AddMinutes(1);
                try
                {
                    db.Execute("UPDATE dbo.UserProfile SET last_online=@0 WHERE UserId=@1",
                        AppFunctions.LocalTime(), userId);
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Could not record storefront activity for user {UserId}.", userId);
                }
            }

            return true;
        }
    }

    public static async Task<IResult> ApplyAdminChange(HttpContext context, IConfiguration configuration)
    {
        string? secret = configuration["SessionRevocation:Secret"];
        string received = context.Request.Headers["X-Abu-Session-Secret"].ToString();
        if (string.IsNullOrWhiteSpace(secret) || !CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(received)))
            return Results.StatusCode(403);

        if (!context.Request.HasFormContentType)
            return Results.BadRequest();

        var form = await context.Request.ReadFormAsync();
        if (!int.TryParse(form["userId"].ToString(), out int userId) || userId <= 0)
            return Results.BadRequest();

        string action = form["action"].ToString();
        if (action != "logout" && action != "block" && action != "unblock")
            return Results.BadRequest();

        lock (Gate(userId))
        lock (AbuCartCache.Gate(userId))
        {
            try
            {
                using var db = Database.Open("faysal");
                int changed = db.QueryValue<int>(@"
                    SET XACT_ABORT ON;
                    BEGIN TRANSACTION;

                    UPDATE dbo.UserProfile
                    SET SessionVersion = CASE WHEN @1 = 'unblock' THEN SessionVersion ELSE SessionVersion + 1 END,
                        IsBlocked = CASE WHEN @1 = 'block' THEN 1 WHEN @1 = 'unblock' THEN 0 ELSE IsBlocked END,
                        BlockUntilUtc = CASE WHEN @1 = 'unblock' THEN NULL ELSE BlockUntilUtc END,
                        force_logout = 0
                    WHERE UserId=@0;

                    DECLARE @changed int = @@ROWCOUNT;
                    IF @changed = 1
                    BEGIN
                        IF @1 IN ('block', 'unblock')
                            UPDATE dbo.users SET is_blocked = CASE WHEN @1 = 'block' THEN 1 ELSE 0 END
                            WHERE u_id=@0;

                        IF @1 IN ('logout', 'block')
                        BEGIN
                            UPDATE dbo.users SET last_logout=@2 WHERE u_id=@0;
                            DELETE FROM dbo.Cart WHERE u_id=@0;
                            DELETE FROM dbo.CartSettings WHERE u_id=@0;
                        END;
                    END;

                    COMMIT TRANSACTION;
                    SELECT @changed;", userId, action, AppFunctions.LocalTime());

                return changed == 1 ? Results.Ok() : Results.NotFound();
            }
            finally
            {
                Cache.Remove(userId);
                AbuCartCache.Invalidate(userId);
            }
        }
    }
}
