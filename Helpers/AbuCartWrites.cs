using System;
using System.Globalization;
using Microsoft.AspNetCore.Http;

namespace Faysal.Helpers;

internal static class AbuCartWrites
{
    internal static string Add(HttpContext context, AbuCartPricing.Quote quote, int packages, int color)
    {
        int userId = WebSecurity.CurrentUserId;
        var now = AppFunctions.LocalTime();

        lock (AbuCartCache.Gate(userId))
        {
            AbuCartCache.Invalidate(userId);
            using var db = Database.Open("faysal");

            var summary = db.QuerySingle(AddSql,
                now, userId, context.Session.Id, packages, quote.Units,
                quote.Quantity.title, quote.Quantity.labor_cost, quote.Quantity.multiplier, quote.LaborCharge,
                quote.Strain.title, quote.Strain.gram_cost, quote.Strain.multiplier, quote.StrainCharge,
                quote.Paper.title, quote.Paper.gram_in_unit, quote.Paper.nick, quote.Paper.unit_cost,
                quote.Mixture.title, quote.Mixture.gram_cost, quote.Mixture.multiplier, quote.MixtureCharge,
                quote.Potency.title, quote.Potency.potency, quote.Potency.nick,
                quote.TotalCost, quote.TotalPrice, quote.UnitCost, quote.UnitPrice, quote.TotalGrams,
                quote.PotentGrams, quote.MixturePrice, quote.PotentPrice, quote.SalePrice, quote.UnitSalePrice,
                now, quote.Quantity.id, quote.Strain.id, quote.Paper.id, quote.Potency.id, quote.Mixture.id, color);

            int count = (int)summary.item_count;
            decimal total = (decimal)summary.order_total;
            AbuCartCache.Publish(userId, new AbuCartCache.Summary(count, total));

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

    private const string AddSql = @"
        SET XACT_ABORT ON;
        BEGIN TRY
            BEGIN TRANSACTION;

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

            INSERT INTO dbo.Cart (ts,u_id,session_id,quanOfPackages,quanInPackage,quan_title,quan_labor_cost,quan_labor_multiplier,quan_labor_charge,strain_title,strain_gram_cost,strain_multiplier,strain_gram_charge,paper_title,paper_gram_in_unit,paper_nick,paper_unit_cost,mixture_title,mixture_gram_cost,mixture_multiplier,mixture_gram_charge,potency_title,potency,potency_nick,total_cost,total_price,unit_cost,unit_price,total_gram,total_potent_gram,mixture_price,potent_price,sale_price,unit_sale_price,last_activity,cart_id,quan_option_id,strain_option_id,paper_option_id,mixture_potency_option_id,mixture_option_id,paper_color)
            VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16, @17, @18, @19, @20, @21, @22, @23, @24, @25, @26, @27, @28, @29, @30, @31, @32, @33, @34, @cartId, @35, @36, @37, @38, @39, @40);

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

            COMMIT TRANSACTION;

            SELECT @count AS item_count, @total AS order_total, @shipping AS shipping_charge,
                @total + @shipping AS order_total_with_sh, @marker AS free_shipping_marker,
                @deficit AS free_shipping_deficit;
        END TRY
        BEGIN CATCH
            IF XACT_STATE() <> 0
                ROLLBACK TRANSACTION;
            THROW;
        END CATCH;";
}
