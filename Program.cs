using Faysal.Helpers;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using static Faysal.Helpers.Faysal;

var builder = WebApplication.CreateBuilder(args);

// Persist Data Protection keys (stable cookie encryption)
var keysDir = Path.Combine(builder.Environment.ContentRootPath, "dpkeys");
Directory.CreateDirectory(keysDir);
builder.Services.AddDataProtection()
    .SetApplicationName("FaysalAuth")
    .PersistKeysToFileSystem(new DirectoryInfo(keysDir));

// Services
builder.Services.AddRazorPages();
builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<IConfiguration>(builder.Configuration);

// Auth (cookie)
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = CookieAuthenticationDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = CookieAuthenticationDefaults.AuthenticationScheme;
    options.DefaultSignInScheme = CookieAuthenticationDefaults.AuthenticationScheme;
})
.AddCookie(options =>
{
    options.LoginPath = "/Login";
    options.LogoutPath = "/Logout";
    options.SlidingExpiration = true;
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.Name = ".Faysal.Auth";
    // Keep SameAsRequest to mirror your current behavior (set Always in prod if desired)
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.ExpireTimeSpan = TimeSpan.FromDays(30);
});

builder.Services.AddAuthorization();

// Session
builder.Services.AddSession(options =>
{
    options.IdleTimeout = TimeSpan.FromHours(1); // match parity with first app
    options.Cookie.HttpOnly = true;
    options.Cookie.IsEssential = true;
});

// Build
var app = builder.Build();
bool useSessionCache = app.Configuration.GetValue<bool>("SessionRevocation:Enabled");
if (useSessionCache && string.IsNullOrWhiteSpace(app.Configuration["SessionRevocation:Secret"]))
    throw new InvalidOperationException("SessionRevocation:Secret is required when session caching is enabled.");

// Env-specific pipeline
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}
else
{
    app.UseExceptionHandler("/Error");
    app.UseHsts();
}

// Honor proxy headers (so external HTTPS is recognized)
app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedFor
    // Optionally set KnownProxies/KnownNetworks if you want to restrict sources.
});

// Match first app’s stance on HTTPS redirection (disabled if TLS is terminated upstream)
// app.UseHttpsRedirection();

app.UseStaticFiles();
app.UseRouting();

app.UseSession();

app.UseAuthentication(); // authenticate BEFORE custom middleware & authorization

// The admin endpoint authenticates separately and does not initialize a customer session.
app.MapPost("/AdminSessionChange", (Func<HttpContext, IConfiguration, Task<IResult>>)AbuSessionState.ApplyAdminChange).AllowAnonymous();

app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.Equals(new PathString("/AdminSessionChange")))
    {
        await next();
        return;
    }

    int userId = WebSecurity.CurrentUserId;
    if (userId > 0)
    {
        bool accepted;
        var logger = ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("RevocationMiddleware");
        try
        {
            var claim = ctx.User.FindFirst("sv")?.Value;
            int claimVersion = int.TryParse(claim, out int parsed) ? parsed : -1;
            if (useSessionCache)
            {
                var path = ctx.Request.Path;
                bool recordActivity = !path.StartsWithSegments("/CatalogImage")
                    && !path.StartsWithSegments("/pImgView")
                    && !path.StartsWithSegments("/MixOptImgView")
                    && !path.StartsWithSegments("/Scripts/UserMonitor");
                accepted = AbuSessionState.Accept(userId, claimVersion, logger, recordActivity);
            }
            else
            {
                using var db = Database.Open("faysal");
                var version = db.QuerySingleOrDefault<int?>(
                    "SELECT SessionVersion FROM dbo.UserProfile WHERE UserId=@0", userId);
                accepted = claimVersion == (version ?? 0);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Could not validate the session for user {UserId}.", userId);
            if (useSessionCache)
            {
                ctx.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
                return;
            }
            accepted = true;
        }

        if (!accepted)
        {
            string path = ctx.Request.Path.Value ?? "";
            // A background image or legacy heartbeat should not consume the revoked cookie
            // before the next storefront interaction can navigate the browser to Login.
            if (path.Equals("/CatalogImage", StringComparison.OrdinalIgnoreCase)
                || path.Equals("/pImgView", StringComparison.OrdinalIgnoreCase)
                || path.Equals("/MixOptImgView", StringComparison.OrdinalIgnoreCase)
                || path.Equals("/Scripts/UserMonitor", StringComparison.OrdinalIgnoreCase))
            {
                ctx.Response.Headers["Cache-Control"] = "no-store";
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }

            await ctx.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            ctx.User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity());
            ctx.Session.Clear();
            string loginUrl = ctx.Request.PathBase.Add(new PathString("/Login")).Value + "?reason=revoked";
            ctx.Response.Headers["Cache-Control"] = "no-store";
            if (string.Equals(ctx.Request.Headers["X-Requested-With"].ToString(), "XMLHttpRequest", StringComparison.OrdinalIgnoreCase))
            {
                ctx.Response.Headers["X-Abu-Login"] = loginUrl;
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            }
            else
                ctx.Response.Redirect(loginUrl);
            return;
        }
    }
    if (WebSecurity.CurrentUserId <= 0 && !await AbuGuestCart.AuthorizeAnonymousAsync(ctx))
        return;

    if (WebSecurity.CurrentUserId > 0 && ctx.GetRouteValue("page") is string page &&
        page.Equals("/Index", StringComparison.OrdinalIgnoreCase))
    {
        AbuGuestCart.MergeAfterLogin(ctx, WebSecurity.CurrentUserId);
    }

    if (WebSecurity.CurrentUserId > 0 && !SessionBootstrapper.IsInitialized(ctx))
    {
        await SessionBootstrapper.InitializeAsync(ctx);
    }

    await next();
});

app.UseAuthorization();

// Configure helpers after DI is available
var httpContextAccessor = app.Services.GetRequiredService<IHttpContextAccessor>();
var configuration = app.Services.GetRequiredService<IConfiguration>();

Database.Configure(configuration);
WebSecurity.Configure(httpContextAccessor, configuration);
AppFunctions.Configure(configuration, httpContextAccessor);

ProductCatalogCache.Configure(app.Logger);
OrderOptionsCache.Configure(app.Logger);

app.MapRazorPages();
app.Run();
