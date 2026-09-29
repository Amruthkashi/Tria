using Npgsql;

namespace backend.Data;

public static class PostgresConnectionHelper
{
    /// <summary>
    /// Parses either a standard ADO.NET key-value connection string or a PostgreSQL URL
    /// (postgres:// or postgresql://) as provided by Render, Supabase, Neon, etc., into an NpgsqlConnectionStringBuilder.
    /// Also handles fallback database passwords from User Secrets or environment variables if needed.
    /// </summary>
    public static NpgsqlConnectionStringBuilder CreateConnectionStringBuilder(string? rawConnectionString, string? fallbackPassword = null)
    {
        var trimmed = rawConnectionString?.Trim().Trim('"', '\'') ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            trimmed = "Host=localhost;Port=5432;Database=TRIA;Username=postgres;";
        }

        NpgsqlConnectionStringBuilder builder;

        if (trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            builder = ParsePostgresUri(trimmed);
        }
        else
        {
            builder = new NpgsqlConnectionStringBuilder(trimmed);
        }

        // Apply fallback password (e.g. from User Secrets DbPassword / Postgres:Password / PGPASSWORD)
        // only if password is not already specified in the connection string.
        if (!string.IsNullOrWhiteSpace(fallbackPassword) && string.IsNullOrWhiteSpace(builder.Password))
        {
            builder.Password = fallbackPassword;
        }

        return builder;
    }

    private static NpgsqlConnectionStringBuilder ParsePostgresUri(string uriString)
    {
        var uri = new Uri(uriString);
        var builder = new NpgsqlConnectionStringBuilder();

        // 1. Host
        if (!string.IsNullOrWhiteSpace(uri.Host))
        {
            builder.Host = uri.Host;
        }

        // 2. Port (defaults to 5432 if omitted)
        builder.Port = uri.Port > 0 ? uri.Port : 5432;

        // 3. Database
        var database = uri.AbsolutePath.Trim('/');
        if (!string.IsNullOrWhiteSpace(database))
        {
            var segments = database.Split('/', StringSplitOptions.RemoveEmptyEntries);
            if (segments.Length > 0)
            {
                builder.Database = Uri.UnescapeDataString(segments[0]);
            }
        }

        // 4. User and Password
        if (!string.IsNullOrWhiteSpace(uri.UserInfo))
        {
            var parts = uri.UserInfo.Split(':', 2);
            var username = Uri.UnescapeDataString(parts[0]);
            if (!string.IsNullOrWhiteSpace(username))
            {
                builder.Username = username;
            }

            if (parts.Length > 1)
            {
                var password = Uri.UnescapeDataString(parts[1]);
                builder.Password = password;
            }
        }

        // 5. Default SSL Configuration for Cloud / Render PostgreSQL
        // In Npgsql 8+, SslMode.Prefer encrypts connection without failing on hostname mismatch of internal container addresses.
        builder.SslMode = SslMode.Prefer;

        // 6. Query Parameters (e.g. ?sslmode=require)
        if (!string.IsNullOrWhiteSpace(uri.Query))
        {
            var query = uri.Query.TrimStart('?');
            var pairs = query.Split('&', StringSplitOptions.RemoveEmptyEntries);
            foreach (var pair in pairs)
            {
                var kv = pair.Split('=', 2);
                var key = Uri.UnescapeDataString(kv[0]).Trim();
                var value = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]).Trim() : string.Empty;

                if (string.Equals(key, "sslmode", StringComparison.OrdinalIgnoreCase))
                {
                    switch (value.ToLowerInvariant())
                    {
                        case "disable":
                            builder.SslMode = SslMode.Disable;
                            break;
                        case "allow":
                            builder.SslMode = SslMode.Allow;
                            break;
                        case "prefer":
                            builder.SslMode = SslMode.Prefer;
                            break;
                        case "require":
                            builder.SslMode = SslMode.Require;
                            break;
                        case "verify-ca":
                            builder.SslMode = SslMode.VerifyCA;
                            break;
                        case "verify-full":
                            builder.SslMode = SslMode.VerifyFull;
                            break;
                    }
                }
                else if (string.Equals(key, "pooling", StringComparison.OrdinalIgnoreCase))
                {
                    if (bool.TryParse(value, out var pooling))
                    {
                        builder.Pooling = pooling;
                    }
                }
                else if (string.Equals(key, "searchpath", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(key, "currentSchema", StringComparison.OrdinalIgnoreCase))
                {
                    builder.SearchPath = value;
                }
                else
                {
                    try
                    {
                        builder[key] = value;
                    }
                    catch
                    {
                        // Ignore unsupported query string parameters safely
                    }
                }
            }
        }

        return builder;
    }
}
