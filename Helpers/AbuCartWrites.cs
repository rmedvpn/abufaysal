using System;
using System.Globalization;
using Microsoft.AspNetCore.Http;

namespace Faysal.Helpers;

internal static class AbuCartWrites
{
    internal static string Add(HttpContext context, AbuCartPricing.Quote quote, int packages, int color, decimal? catalogPrice = null, string? catalogTitle = null, string? catalogJson = null)
    {
        var now = AppFunctions.LocalTime();
        return Write(context, AddSql, now, AbuGuestCart.Owner(context, create: true), context.Session.Id,
            packages, quote.Units, catalogTitle ?? quote.Quantity.title, quote.Quantity.labor_cost,
            quote.Quantity.multiplier, quote.LaborCharge, quote.Strain.title, quote.Strain.gram_cost,
            quote.Strain.multiplier, quote.StrainCharge, quote.Paper.title, quote.Paper.gram_in_unit,
            quote.Paper.nick, quote.Paper.unit_cost, quote.Mixture.title, quote.Mixture.gram_cost,
            quote.Mixture.multiplier, quote.MixtureCharge, quote.Potency.title, quote.Potency.potency,
            quote.Potency.nick, quote.TotalCost, quote.TotalPrice, quote.UnitCost, quote.UnitPrice,
            quote.TotalGrams, quote.PotentGrams, quote.MixturePrice, quote.PotentPrice, catalogPrice ?? quote.SalePrice,
            catalogPrice is decimal price ? price / quote.Units : quote.UnitSalePrice, now, quote.Quantity.id, quote.Strain.id, quote.Paper.id, quote.Potency.id,
            quote.Mixture.id, color, catalogJson);
    }

    internal static string AddCatalog(HttpContext context, string title, string description, decimal price, string json)
    {
        return Write(context, AddCatalogSql, AppFunctions.LocalTime(), AbuGuestCart.Owner(context, create: true),
            context.Session.Id, title, description, price, json);
    }

    private static string Write(HttpContext context, string sql, params object?[] args)
    {
        int userId = (int)args[1]!;
        if (userId == 0)
            return "!$!נא להתחבר כדי להוסיף פריטים לסל.";
        lock (AbuCartCache.Gate(userId))
        {
            AbuCartCache.Invalidate(userId);
            using var db = Database.Open("faysal");
            var summary = db.QuerySingle(sql, args);

            if (summary == null)
                return "!$!הסל כבר הועבר לחשבון. נא לרענן את הדף.";

            int count = (int)summary.item_count;
            decimal total = (decimal)summary.order_total;
            AbuCartCache.Publish(userId, AbuCartCache.CreateSummary(count, total, (string?)summary.catalog_quantities));

            var culture = CultureInfo.GetCultureInfo("he-IL");
            context.Session.SetString("Cart_OrderTotal", total.ToString(culture));
            context.Session.SetString("Cart_ShippingCharge", ((decimal)summary.shipping_charge).ToString(culture));
            context.Session.SetString("Cart_OrderTotalWithShipping", ((decimal)summary.order_total_with_sh).ToString(culture));
            context.Session.SetString("Cart_FreeShippingMarker", ((decimal)summary.free_shipping_marker).ToString(culture));
            context.Session.SetString("Cart_FreeShippingDeficit", ((decimal)summary.free_shipping_deficit).ToString(culture));
            context.Session.SetInt32("Cart_ItemCounter", count);
            return "OK";
        }
    }

    private const string StartSql = @"
        SET XACT_ABORT ON;
        BEGIN TRY
            BEGIN TRANSACTION;

            IF @1 < 0 AND NOT EXISTS (
                SELECT 1 FROM dbo.GuestCartOwners WITH (UPDLOCK, HOLDLOCK)
                WHERE owner_id = @1 AND claimed = 0)
            BEGIN
                COMMIT TRANSACTION;
                RETURN;
            END;

            DECLARE @cartId int;

            SELECT TOP (1) @cartId = id
            FROM dbo.CartSettings WITH (UPDLOCK, HOLDLOCK)
            WHERE u_id = @1
            ORDER BY id DESC;

            IF @cartId IS NULL
            BEGIN
                INSERT INTO dbo.CartSettings (ts, last_active, u_id)
                VALUES (@0, @0, @1);

                SET @cartId = CONVERT(int, SCOPE_IDENTITY());
            END;

";

    private const string AddSql = StartSql + @"
            INSERT INTO dbo.Cart (ts,u_id,session_id,quanOfPackages,quanInPackage,quan_title,quan_labor_cost,quan_labor_multiplier,quan_labor_charge,strain_title,strain_gram_cost,strain_multiplier,strain_gram_charge,paper_title,paper_gram_in_unit,paper_nick,paper_unit_cost,mixture_title,mixture_gram_cost,mixture_multiplier,mixture_gram_charge,potency_title,potency,potency_nick,total_cost,total_price,unit_cost,unit_price,total_gram,total_potent_gram,mixture_price,potent_price,sale_price,unit_sale_price,last_activity,cart_id,quan_option_id,strain_option_id,paper_option_id,mixture_potency_option_id,mixture_option_id,paper_color,CatalogItemJson)
            VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16, @17, @18, @19, @20, @21, @22, @23, @24, @25, @26, @27, @28, @29, @30, @31, @32, @33, @34, @cartId, @35, @36, @37, @38, @39, @40, @41);

        " + FinishSql;

    private const string AddCatalogSql = StartSql + @"
            INSERT INTO dbo.Cart (
                ts, u_id, session_id, cart_id, last_activity,
                quanOfPackages, quanInPackage, quan_title,
                strain_title, paper_title, paper_nick, mixture_title, potency_title, potency_nick,
                quan_labor_cost, quan_labor_multiplier, quan_labor_charge,
                strain_gram_cost, strain_multiplier, strain_gram_charge,
                paper_gram_in_unit, paper_unit_cost,
                mixture_gram_cost, mixture_multiplier, mixture_gram_charge, potency,
                total_cost, total_price, unit_cost, unit_price, total_gram, total_potent_gram,
                mixture_price, potent_price, sale_price, unit_sale_price,
                quan_option_id, strain_option_id, paper_option_id, mixture_potency_option_id,
                mixture_option_id, paper_color, CatalogItemJson)
            VALUES (
                @0, @1, @2, @cartId, @0,
                1, 1, @3,
                @4, N'', N'', N'', N'', N'',
                0, 0, 0,
                0, 0, 0,
                0, 0,
                0, 0, 0, 0,
                0, @5, 0, @5, 0, 0,
                0, 0, @5, @5,
                0, 0, 0, 0,
                0, 0, @6);
        " + FinishSql;

    private const string FinishSql = @"
            DECLARE @count int, @total money;
            SELECT @count = COUNT(*), @total = SUM(sale_price * quanOfPackages)
            FROM dbo.Cart
            WHERE cart_id = @cartId AND u_id = @1;

            DECLARE @shipping money = COALESCE((
                SELECT TOP (1) TRY_CONVERT(int, propertyValue)
                FROM dbo.AppProperties
                WHERE propertyName = N'DefaultShippingCharge'
                ORDER BY id DESC
            ), 0);
            DECLARE @marker money = COALESCE((
                SELECT TOP (1) TRY_CONVERT(int, propertyValue)
                FROM dbo.AppProperties
                WHERE propertyName = N'FreeShippingMarker'
                ORDER BY id DESC
            ), 0);

            DECLARE @deficit money = 0;
            IF @total > @marker
                SET @shipping = 0;
            ELSE
                SET @deficit = @marker - @total;

            UPDATE dbo.CartSettings
            SET last_active = @0, order_total = @total, shipping_charge = @shipping,
                order_total_with_sh = @total + @shipping, free_shipping_deficit = @deficit
            WHERE id = @cartId AND u_id = @1;

            DECLARE @catalogUserId int = @1;
            DECLARE @catalogQuantities nvarchar(max) = (" + AbuCartCache.CatalogQuantitiesSql + @");

            COMMIT TRANSACTION;

            SELECT @count AS item_count, @total AS order_total, @shipping AS shipping_charge,
                @total + @shipping AS order_total_with_sh, @marker AS free_shipping_marker,
                @deficit AS free_shipping_deficit, @catalogQuantities AS catalog_quantities;
        END TRY
        BEGIN CATCH
            IF XACT_STATE() <> 0
                ROLLBACK TRANSACTION;
            THROW;
        END CATCH;";
}
