using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Microsoft.AspNetCore.Http;

namespace Faysal.Helpers;

public static class AbuCatalogCart
{
    public sealed record Choice(int Id, string Title);
    public sealed record BundleMenu(int Id, string Title, decimal Price, IReadOnlyList<IReadOnlyList<Choice>> Slots);

    public static BundleMenu? GetBundle(int id)
    {
        return ReadBundle(ProductCatalogCache.Current, id);
    }

    private static BundleMenu? ReadBundle(ProductCatalogCache.CatalogSnapshot catalog, int id)
    {
        var bundle = Find(catalog.Bundles, id);
        if (bundle.ValueKind == JsonValueKind.Undefined ||
            !ReadPrice(bundle, out var price) ||
            !bundle.TryGetProperty("slots", out var slots) || slots.ValueKind != JsonValueKind.Array ||
            slots.GetArrayLength() == 0)
            return null;

        var products = catalog.Products.ToDictionary(item => Number(item, "id"));
        var choices = new List<IReadOnlyList<Choice>>();

        foreach (var slot in slots.EnumerateArray())
        {
            int defaultId = Number(slot, "default_product_id");
            if (defaultId <= 0 || !products.TryGetValue(defaultId, out var defaultProduct))
                return null;

            var slotChoices = new List<Choice> { new(defaultId, Title(defaultProduct)) };
            var seen = new HashSet<int> { defaultId };

            if (slot.TryGetProperty("replacement_product_ids", out var replacements))
            {
                if (replacements.ValueKind != JsonValueKind.Array) return null;
                foreach (var replacement in replacements.EnumerateArray())
                {
                    if (replacement.ValueKind != JsonValueKind.Number ||
                        !replacement.TryGetInt32(out int replacementId) ||
                        !products.TryGetValue(replacementId, out var product))
                        return null;

                    if (seen.Add(replacementId))
                        slotChoices.Add(new Choice(replacementId, Title(product)));
                }
            }
            choices.Add(slotChoices);
        }
        return new BundleMenu(id, Title(bundle), price, choices);
    }

    public static string Add(HttpContext context)
    {
        if (WebSecurity.CurrentUserId <= 0)
            return "!$!נא להתחבר כדי להוסיף מוצר או חבילה לסל.";

        var form = context.Request.Form;
        if (!int.TryParse(form["catalogId"], out int id) || id <= 0)
            return "!$!הפריט אינו זמין.";

        var catalog = ProductCatalogCache.Current;

        if (form["catalogKind"] == "product")
        {
            var product = Find(catalog.Products, id);
            if (!ReadPrice(product, out decimal price))
                return "!$!המוצר אינו זמין.";

            string title = Title(product);
            string json = JsonSerializer.Serialize(new { schema_version = 1, kind = "product", id, title, price, product });
            if (product.TryGetProperty("is_preconfigured", out var preset) && preset.ValueKind == JsonValueKind.True)
            {
                var quote = AbuCartPricing.Calculate(OrderOptionsCache.Get(),
                    Number(product, "quan_option_id"), Number(product, "strain_option_id"),
                    Number(product, "paper_option_id"), Number(product, "mixture_potency_option_id"),
                    Number(product, "mixture_option_id"));

                if (quote == null)
                    return "!$!אפשרויות המוצר אינן זמינות כרגע.";

                return AbuCartWrites.Add(context, quote, 1, Number(product, "paper_color"), price, LimitTitle(title), json);
            }

            return AbuCartWrites.AddCatalog(context, LimitTitle(title), "", price, json);
        }

        if (form["catalogKind"] != "bundle")
            return "!$!סוג הפריט אינו תקין.";

        var bundle = ReadBundle(catalog, id);
        var submitted = form["productIds"];
        if (bundle == null || submitted.Count != bundle.Slots.Count)
            return "!$!נא לבחור מוצר בכל חלק של החבילה.";

        var selected = new List<JsonElement>(submitted.Count);
        for (int i = 0; i < submitted.Count; i++)
        {
            if (!int.TryParse(submitted[i], out int productId) ||
                !bundle.Slots[i].Any(choice => choice.Id == productId))
                return "!$!אחד המוצרים שנבחרו אינו זמין בחלק זה של החבילה.";

            selected.Add(Find(catalog.Products, productId));
        }

        string bundleJson = JsonSerializer.Serialize(new
        {
            schema_version = 1, kind = "bundle", id, title = bundle.Title, price = bundle.Price, products = selected
        });

        string summary = LimitTitle(string.Join(" + ", selected.Select(Title)));
        return AbuCartWrites.AddCatalog(context, LimitTitle(bundle.Title), summary, bundle.Price, bundleJson);
    }

    private static JsonElement Find(IReadOnlyList<JsonElement> items, int id)
    {
        return items.FirstOrDefault(item => Number(item, "id") == id);
    }

    private static int Number(JsonElement item, string name)
    {
        return item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) &&
            value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : 0;
    }

    private static string Title(JsonElement item)
    {
        return item.TryGetProperty("title", out var value) ? value.GetString() ?? "" : "";
    }

    private static bool ReadPrice(JsonElement item, out decimal price)
    {
        price = 0;
        return item.ValueKind == JsonValueKind.Object && item.TryGetProperty("price", out var value) &&
            value.ValueKind == JsonValueKind.Number && value.TryGetDecimal(out price) && price >= 0;
    }

    private static string LimitTitle(string title) => title.Length <= 250 ? title : title.Substring(0, 250);
}
