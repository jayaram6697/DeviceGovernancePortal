using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.Cookies;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

var sqliteConnectionString = builder.Configuration.GetConnectionString("FallbackConnection")
    ?? "Data Source=mdm_governance.db";
var postgresConnectionString = NormalizePostgresConnectionString(
    builder.Configuration.GetConnectionString("DefaultConnection"));

var usePostgres = false;
var postgresConnectionError = string.Empty;
var isLocalDotnetRun = builder.Environment.IsDevelopment()
    && !builder.Environment.IsEnvironment("Docker")
    && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("DOTNET_RUNNING_IN_CONTAINER"));

if (!string.IsNullOrWhiteSpace(postgresConnectionString))
{
    try
    {
        var databaseOptions = new DbContextOptionsBuilder<DataContext>()
            .UseNpgsql(postgresConnectionString)
            .Options;

        await using (var databaseProbe = new DataContext(databaseOptions))
        {
            usePostgres = await databaseProbe.Database.CanConnectAsync();
        }
    }
    catch (Exception ex)
    {
        postgresConnectionError = ex.Message;
        usePostgres = false;
    }
}

if (isLocalDotnetRun)
{
    usePostgres = false;
}

if (builder.Environment.IsProduction() && !usePostgres)
{
    throw new InvalidOperationException(
        "Production requires a reachable PostgreSQL database. Configure ConnectionStrings:DefaultConnection.");
}

if (isLocalDotnetRun)
{
    builder.WebHost.UseUrls("http://localhost:5080");
}
else if (string.IsNullOrWhiteSpace(builder.Configuration["ASPNETCORE_URLS"]))
{
    builder.WebHost.UseUrls("http://+:5080");
}

builder.Services.AddControllers()
    .AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddAuthentication("PortalCookie")
    .AddCookie("PortalCookie", options =>
    {
        options.Cookie.Name = "GateLogiq.Portal";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddDbContext<DataContext>(options =>
{
    if (usePostgres && !string.IsNullOrWhiteSpace(postgresConnectionString))
    {
        options.UseNpgsql(postgresConnectionString);
    }
    else
    {
        options.UseSqlite(sqliteConnectionString);
    }
});
builder.Services.AddSingleton<IDeviceGovernanceStore, InMemoryDeviceGovernanceStore>();
builder.Services.AddScoped<DemoDataSeeder>();
builder.Services.AddScoped<IWorkApplicationRegistryService, WorkApplicationRegistryService>();
builder.Services.AddDataProtection();
builder.Services.AddScoped<IMdmProviderAdapter, DevelopmentMdmProviderAdapter>();
builder.Services.AddScoped<IMdmIntegrationService, MdmIntegrationService>();
builder.Services.AddSingleton<MdmIntegrationPermissionService>();
builder.Services.AddScoped<IRemoteCommandProviderAdapter, DevelopmentRemoteCommandProviderAdapter>();
builder.Services.AddScoped<IRemoteCommandService, RemoteCommandService>();
builder.Services.AddScoped<IWorkspaceAlertService, WorkspaceAlertService>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddScoped<IWorkspaceManagementService, WorkspaceManagementService>();
builder.Services.AddScoped<IPortalSettingsService, PortalSettingsService>();
builder.Services.AddSingleton<RemoteCommandQueue>();
builder.Services.AddSingleton<IRemoteCommandQueue>(services =>
    services.GetRequiredService<RemoteCommandQueue>());
builder.Services.AddHostedService(services =>
    services.GetRequiredService<RemoteCommandQueue>());
builder.Services.AddCors(options => options.AddPolicy("ReactDevelopmentClient", policy =>
{
    if (builder.Environment.IsDevelopment())
    {
        policy.SetIsOriginAllowed(origin =>
            Uri.TryCreate(origin, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttp
            && (string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase)
                || string.Equals(uri.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase)));
    }
    else
    {
        policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173");
    }

    policy
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials();
}));

var app = builder.Build();

if (usePostgres)
{
    app.Logger.LogInformation("Using PostgreSQL database for this environment.");
}
else
{
    app.Logger.LogWarning(
        "PostgreSQL is unavailable or local SQLite mode is active. Using the persistent SQLite database: {ConnectionString}",
        sqliteConnectionString);

    if (!string.IsNullOrWhiteSpace(postgresConnectionError))
    {
        app.Logger.LogWarning("PostgreSQL connection probe failed: {Error}", postgresConnectionError);
    }
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options => options.RoutePrefix = "swagger");
}
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseCors("ReactDevelopmentClient");
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (context, next) =>
{
    var path = context.Request.Path;
    if ((path.StartsWithSegments("/api/v1/admin") || path.StartsWithSegments("/api/v1/access"))
        && context.User.Identity?.IsAuthenticated == true
        && !context.User.IsInRole("SystemAdmin"))
    {
        var tenantClaim = context.User.FindFirst("tenant_id")?.Value;
        var requestedTenant = context.Request.Headers["X-Tenant-Id"].ToString();
        if (string.IsNullOrWhiteSpace(tenantClaim)
            || !string.Equals(tenantClaim, requestedTenant, StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { message = "You do not have access to this company." });
            return;
        }

        var requestedWorkspace = context.Request.Headers["X-Workspace-Id"].ToString();
        if (Guid.TryParse(requestedWorkspace, out var workspaceId)
            && !context.User.Claims.Any(claim => claim.Type == "workspace_id"
                && Guid.TryParse(claim.Value, out var assignedWorkspace) && assignedWorkspace == workspaceId))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { message = "You do not have access to this workspace." });
            return;
        }

        var isAccessEvaluation = path.Equals("/api/v1/access/evaluate", StringComparison.OrdinalIgnoreCase)
            && HttpMethods.IsPost(context.Request.Method);
        if (!HttpMethods.IsGet(context.Request.Method)
            && !isAccessEvaluation
            && !context.User.IsInRole("WorkspaceAdmin"))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { message = "You do not have permission to make this change." });
            return;
        }
    }

    await next();
});
app.MapControllers().RequireAuthorization();
app.MapFallback(async context =>
{
    var path = context.Request.Path;
    if (path.StartsWithSegments("/api")
        || path.StartsWithSegments("/health")
        || path.StartsWithSegments("/swagger")
        || Path.HasExtension(path.Value ?? string.Empty))
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    var indexPath = Path.Combine(app.Environment.WebRootPath ?? "wwwroot", "index.html");
    if (!File.Exists(indexPath))
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(indexPath);
}).AllowAnonymous();

using (var scope = app.Services.CreateScope())
{
    var dataContext = scope.ServiceProvider.GetRequiredService<DataContext>();

    try
    {
        var appliedMigrations = await dataContext.Database.GetAppliedMigrationsAsync();
        var hasLegacySqliteSchema = !usePostgres
            && !appliedMigrations.Any()
            && await HasSqliteDeviceSchemaAsync(dataContext);

        if (hasLegacySqliteSchema)
        {
            await dataContext.Database.EnsureCreatedAsync();
            await dataContext.EnsureSqliteLifecycleStateColumnAsync();
            await dataContext.EnsureSqliteInventoryColumnsAsync();
            await dataContext.EnsureSqliteApplicationTableAsync();
            await dataContext.EnsureSqliteMdmIntegrationTablesAsync();
            await dataContext.EnsureSqliteRemoteCommandTablesAsync();
            await dataContext.EnsureSqliteAlertTablesAsync();
            await dataContext.EnsureSqliteReportTablesAsync();
            await dataContext.EnsureSqliteWorkspaceTablesAsync();
            await dataContext.EnsureSqlitePortalSettingsTablesAsync();
            await dataContext.EnsureSqlitePortalUserTablesAsync();
            await dataContext.EnsureSqliteTrackingPolicyTableAsync();
            await MarkLegacySqliteMigrationsAppliedAsync(dataContext);
        }
        else if (usePostgres)
        {
            await dataContext.Database.MigrateAsync();
        }
        else
        {
            await dataContext.Database.EnsureCreatedAsync();
        }

        await dataContext.EnsureAuditIntegrityAsync();
        var seeder = scope.ServiceProvider.GetRequiredService<DemoDataSeeder>();
        await seeder.SeedIfEmptyAsync();
    }
    catch (Exception ex)
    {
        app.Logger.LogCritical(ex, "Database initialization failed; the API cannot start.");
        throw;
    }
}

app.Run();

static async Task<bool> HasSqliteDeviceSchemaAsync(DataContext dataContext)
{
    var connection = dataContext.Database.GetDbConnection();
    var closeConnection = connection.State != System.Data.ConnectionState.Open;
    if (closeConnection)
    {
        await connection.OpenAsync();
    }

    try
    {
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'DeviceMasterRecords' LIMIT 1;";
        return await command.ExecuteScalarAsync() is not null;
    }
    finally
    {
        if (closeConnection)
        {
            await connection.CloseAsync();
        }
    }
}

static string? NormalizePostgresConnectionString(string? value)
{
    if (string.IsNullOrWhiteSpace(value)
        || !Uri.TryCreate(value, UriKind.Absolute, out var databaseUri)
        || (databaseUri.Scheme != "postgres" && databaseUri.Scheme != "postgresql"))
    {
        return value;
    }

    var credentials = databaseUri.UserInfo.Split(':', 2);
    if (credentials.Length != 2)
    {
        throw new InvalidOperationException("The PostgreSQL URL must include a username and password.");
    }

    return new NpgsqlConnectionStringBuilder
    {
        Host = databaseUri.Host,
        Port = databaseUri.Port > 0 ? databaseUri.Port : 5432,
        Database = Uri.UnescapeDataString(databaseUri.AbsolutePath.TrimStart('/')),
        Username = Uri.UnescapeDataString(credentials[0]),
        Password = Uri.UnescapeDataString(credentials[1]),
        SslMode = SslMode.Require
    }.ConnectionString;
}

static async Task MarkLegacySqliteMigrationsAppliedAsync(DataContext dataContext)
{
    await dataContext.Database.ExecuteSqlRawAsync(
        "CREATE TABLE IF NOT EXISTS \"__EFMigrationsHistory\" (\"MigrationId\" TEXT NOT NULL CONSTRAINT \"PK___EFMigrationsHistory\" PRIMARY KEY, \"ProductVersion\" TEXT NOT NULL);");

    var productVersion = typeof(DbContext).Assembly.GetName().Version?.ToString(3) ?? "8.0.11";
    foreach (var migration in dataContext.Database.GetMigrations())
    {
        await dataContext.Database.ExecuteSqlRawAsync(
            "INSERT OR IGNORE INTO \"__EFMigrationsHistory\" (\"MigrationId\", \"ProductVersion\") VALUES ({0}, {1});",
            migration,
            productVersion);
    }
}