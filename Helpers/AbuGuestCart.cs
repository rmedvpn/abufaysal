using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Http;

namespace Faysal.Helpers;

public static class AbuGuestCart
{
    private const string SessionKey = "Abu_GuestCartToken";
    private const string OwnerKey = "Abu_GuestCartOwner";
    public const string MergeReviewKey = "Abu_GuestCartNeedsReview";

    public static bool IsAllowed(HttpContext context)
    {
        const string key = "Abu_AllowGuestMode";
        if (context.Items.TryGetValue(key, out var cached))
            return cached is true;

        bool allowed = bool.TryParse(AppFunctions.GetAppProperty("AllowGuestMode"), out var value) && value;
        context.Items[key] = allowed;
        return allowed;
    }

    public static async Task<bool> AuthorizeAnonymousAsync(HttpContext context)
    {
        if (context.GetRouteValue("page") is not string page)
            return true;

        string route = page.ToLowerInvariant();
        if (route is "/login" or "/register" or "/join" or "/signup" or
            "/registrationterms" or "/register_thankyou" or "/forgotpassword" or "/contact" or "/error")
            return true;

        string action = "";
        if (route is "/caller" or "/scripts/ajaxactions" or "/scripts/ajaxhandler")
        {
            string key = route == "/caller" ? "p1" : "theAction";
            var form = context.Request.HasFormContentType ? await context.Request.ReadFormAsync() : null;
            action = form != null && form.ContainsKey(key)
                ? form[key].ToString()
                : context.Request.Query[key].ToString();

            if ((route == "/caller" && action is ("Join" or "RegCodeSignup" or "RegStatementHeb" or "TermsHeb")) ||
                (route == "/scripts/ajaxactions" && action is ("RegisterProspect" or "CheckRegistrationCode" or "UserSignUp")))
                return true;
        }

        bool storefront = route switch
        {
            "/index" or "/main" or "/main3" or "/order" or "/catalogcart" or "/catalogimage" or
            "/productinfo" or "/bundleinfo" or "/bundleselection" or "/customorder" or
            "/builderstraininfo" or "/pimgview" or "/mixoptimgview" => true,
            "/caller" => action is "MainMenu" or "FAQ" or "StrainInfo",
            "/scripts/ajaxhandler" => action is "Order" or "Cart" or "CheckoutItems" or "CalcItemCost",
            "/scripts/ajaxactions" => action is "AddToCart" or "CartAction" or "ClearCart",
            _ => false
        };

        if (storefront && IsAllowed(context))
        {
            if (route is "/index" or "/main" or "/main3")
                StartSession(context);
            return true;
        }

        string login = context.Request.PathBase.Add(new PathString("/Login")).Value!;
        if ((route == "/caller" && action == "CartCheckout") ||
            (route == "/scripts/ajaxhandler" && action == "Checkout") || route == "/checkout")
        {
            string resume = context.Request.PathBase.Add(new PathString("/")).Value + "?checkout=1";
            login += "?ReturnUrl=" + Uri.EscapeDataString(resume);
        }

        context.Response.Headers["Cache-Control"] = "no-store";
        if (route is "/caller" or "/catalogcart" or "/scripts/ajaxhandler" or "/scripts/ajaxactions" ||
            context.Request.Headers["X-Requested-With"] == "XMLHttpRequest")
        {
            context.Response.Headers["X-Abu-Login"] = login;
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        }
        else
        {
            context.Response.Redirect(login);
        }

        return false;
    }

    // Establish a server-side token on the home page before parallel cart requests.
    public static void StartSession(HttpContext context)
    {
        if (context.Session.GetString(SessionKey) == null)
            context.Session.SetString(SessionKey, Guid.NewGuid().ToString("N"));
    }

    public static int Owner(HttpContext context, bool create = false)
    {
        int userId = WebSecurity.CurrentUserId;
        if (userId > 0)
            return userId;

        if (!IsAllowed(context))
            return 0;

        if (context.Items.TryGetValue(OwnerKey, out var cached) && cached is int existing && (existing != 0 || !create))
            return existing;

        if (create)
            StartSession(context);

        string? token = context.Session.GetString(SessionKey);
        if (token == null)
            return 0;

        using var db = Database.Open("faysal");
        int owner = create
            ? db.QuerySingle<int>(@"
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @owner int;
SELECT @owner = owner_id FROM dbo.GuestCartOwners WITH (UPDLOCK, HOLDLOCK) WHERE token = @0;
IF @owner IS NULL
BEGIN
    INSERT INTO dbo.GuestCartOwners (token) VALUES (@0);
    SET @owner = CONVERT(int, SCOPE_IDENTITY());
END;
COMMIT TRANSACTION;
SELECT @owner WHERE EXISTS (SELECT 1 FROM dbo.GuestCartOwners WHERE owner_id = @owner AND claimed = 0);", token)
            : db.QuerySingle<int>("SELECT owner_id FROM dbo.GuestCartOwners WHERE token=@0 AND claimed=0", token);

        context.Items[OwnerKey] = owner;
        return owner;
    }

    public static void MergeAfterLogin(HttpContext context, int userId)
    {
        var token = context.Session.GetString(SessionKey);
        if (userId <= 0 || token == null)
            return;

        using var db = Database.Open("faysal");
        lock (AbuCartCache.Gate(userId))
        {
            int result = db.QuerySingle<int>(MergeSql, token, userId, AppFunctions.LocalTime());
            context.Session.Remove(SessionKey);
            if (result == 0)
                return;

            AbuCartCache.Invalidate(userId);
            Faysal.CartReCalculate(context);
            if (result == 2)
                context.Session.SetInt32(MergeReviewKey, 1);
        }
    }

    private const string MergeSql = @"
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @guest int, @cartId int, @result int = 0;
SELECT @guest = owner_id FROM dbo.GuestCartOwners WITH (UPDLOCK, HOLDLOCK)
WHERE token = @0 AND claimed = 0;

IF @guest IS NOT NULL
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.Cart WHERE u_id = @guest)
    BEGIN
        SELECT TOP (1) @cartId = id FROM dbo.CartSettings WITH (UPDLOCK, HOLDLOCK)
        WHERE u_id = @1 ORDER BY id DESC;

        SET @result = CASE WHEN EXISTS (SELECT 1 FROM dbo.Cart WHERE u_id = @1) THEN 2 ELSE 1 END;

        IF @cartId IS NULL
        BEGIN
            INSERT INTO dbo.CartSettings (ts,last_active,u_id) VALUES (@2,@2,@1);
            SET @cartId = CONVERT(int, SCOPE_IDENTITY());
        END;

        UPDATE dbo.Cart SET u_id = @1, cart_id = @cartId
        WHERE u_id = @guest OR (u_id = @1 AND (cart_id IS NULL OR cart_id <> @cartId));

        DECLARE @total money = (
            SELECT COALESCE(SUM(sale_price * quanOfPackages), 0)
            FROM dbo.Cart WHERE u_id = @1
        );
        DECLARE @shipping money = COALESCE((
            SELECT TOP (1) TRY_CONVERT(int, propertyValue) FROM dbo.AppProperties
            WHERE propertyName = N'DefaultShippingCharge' ORDER BY id DESC
        ), 0);
        DECLARE @marker money = COALESCE((
            SELECT TOP (1) TRY_CONVERT(int, propertyValue) FROM dbo.AppProperties
            WHERE propertyName = N'FreeShippingMarker' ORDER BY id DESC
        ), 0);

        IF @total > @marker SET @shipping = 0;

        UPDATE dbo.CartSettings
        SET last_active = @2, order_total = @total, shipping_charge = @shipping,
            order_total_with_sh = @total + @shipping,
            free_shipping_deficit = CASE WHEN @total > @marker THEN 0 ELSE @marker - @total END
        WHERE id = @cartId;
    END;

    DELETE FROM dbo.CartSettings WHERE u_id = @guest;
    UPDATE dbo.GuestCartOwners SET claimed = 1 WHERE owner_id = @guest;
END;

COMMIT TRANSACTION;
SELECT @result;";
}
