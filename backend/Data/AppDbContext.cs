using backend.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<UserProfile> UserProfiles => Set<UserProfile>();
    public DbSet<Trip> Trips => Set<Trip>();
    public DbSet<TripMember> TripMembers => Set<TripMember>();
    public DbSet<GroupMessage> GroupMessages => Set<GroupMessage>();
    public DbSet<TripPoll> TripPolls => Set<TripPoll>();
    public DbSet<PollOption> PollOptions => Set<PollOption>();
    public DbSet<PollVote> PollVotes => Set<PollVote>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<TripCategory> TripCategories => Set<TripCategory>();
    public DbSet<TripMemberLocation> TripMemberLocations => Set<TripMemberLocation>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // ── 1. UserProfile Entity Configuration ──────────────────────────────
        modelBuilder.Entity<UserProfile>(entity =>
        {
            entity.ToTable("user_profiles");

            // Primary key is the Supabase Auth UUID (assigned externally, not database-generated)
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .ValueGeneratedNever()
                .HasColumnName("id");

            entity.Property(e => e.Email)
                .IsRequired()
                .HasMaxLength(255)
                .HasColumnName("email");

            entity.HasIndex(e => e.Email)
                .IsUnique()
                .HasDatabaseName("ix_user_profiles_email");

            entity.Property(e => e.Username)
                .HasMaxLength(100)
                .HasColumnName("username");

            entity.Property(e => e.FullName)
                .HasMaxLength(150)
                .HasColumnName("full_name");

            entity.Property(e => e.AvatarUrl)
                .HasMaxLength(500)
                .HasColumnName("avatar_url");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            entity.Property(e => e.UpdatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("updated_at");
        });

        // ── 2. Trip Entity Configuration ─────────────────────────────────────
        modelBuilder.Entity<Trip>(entity =>
        {
            entity.ToTable("trips");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.OwnerId)
                .IsRequired()
                .HasColumnName("owner_id");

            entity.Property(e => e.Title)
                .IsRequired()
                .HasMaxLength(200)
                .HasColumnName("title");

            entity.Property(e => e.Destination)
                .IsRequired()
                .HasMaxLength(100)
                .HasColumnName("destination");

            entity.Property(e => e.Category)
                .HasMaxLength(50)
                .HasColumnName("category");

            entity.Property(e => e.Status)
                .IsRequired()
                .HasMaxLength(20)
                .HasDefaultValue("Draft")
                .HasColumnName("status");

            entity.Property(e => e.StartDate)
                .HasColumnType("date")
                .HasColumnName("start_date");

            entity.Property(e => e.EndDate)
                .HasColumnType("date")
                .HasColumnName("end_date");

            entity.Property(e => e.TotalDays)
                .IsRequired()
                .HasDefaultValue(1)
                .HasColumnName("total_days");

            entity.Property(e => e.Price)
                .HasMaxLength(50)
                .HasColumnName("price");

            entity.Property(e => e.ClientGroup)
                .HasMaxLength(150)
                .HasColumnName("client_group");

            entity.Property(e => e.CoverImageUrl)
                .HasMaxLength(500)
                .HasColumnName("cover_image_url");

            entity.Property(e => e.PrimaryHotel)
                .HasMaxLength(150)
                .HasColumnName("primary_hotel");

            entity.Property(e => e.PrimaryFlight)
                .HasMaxLength(100)
                .HasColumnName("primary_flight");

            entity.Property(e => e.ItineraryData)
                .HasColumnType("jsonb")
                .HasColumnName("itinerary_data");

            entity.Property(e => e.JoinCode)
                .HasMaxLength(6)
                .HasColumnName("join_code");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            entity.Property(e => e.UpdatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("updated_at");

            // Foreign Key Relationship to UserProfile
            entity.HasOne(e => e.Owner)
                .WithMany(u => u.Trips)
                .HasForeignKey(e => e.OwnerId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trips_user_profiles_owner_id");

            // Indexes for fast lookup by owner, status, and active date ranges
            entity.HasIndex(e => e.OwnerId)
                .HasDatabaseName("ix_trips_owner_id");

            entity.HasIndex(e => e.Status)
                .HasDatabaseName("ix_trips_status");

            entity.HasIndex(e => new { e.OwnerId, e.Status })
                .HasDatabaseName("ix_trips_owner_id_status");

            entity.HasIndex(e => new { e.StartDate, e.EndDate })
                .HasDatabaseName("ix_trips_start_end_date");

            // Unique partial index for JoinCode (only non-null codes must be unique)
            entity.HasIndex(e => e.JoinCode)
                .IsUnique()
                .HasFilter("join_code IS NOT NULL")
                .HasDatabaseName("ix_trips_join_code");
        });

        // ── 3. TripMember Entity Configuration ───────────────────────────────
        modelBuilder.Entity<TripMember>(entity =>
        {
            entity.ToTable("trip_members");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.TripId)
                .IsRequired()
                .HasColumnName("trip_id");

            entity.Property(e => e.UserId)
                .IsRequired()
                .HasColumnName("user_id");

            entity.Property(e => e.Role)
                .IsRequired()
                .HasMaxLength(20)
                .HasDefaultValue("Member")
                .HasColumnName("role");

            entity.Property(e => e.JoinedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("joined_at");

            // Relationships
            entity.HasOne(e => e.Trip)
                .WithMany(t => t.Members)
                .HasForeignKey(e => e.TripId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_members_trips_trip_id");

            entity.HasOne(e => e.User)
                .WithMany(u => u.Memberships)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_trip_members_user_profiles_user_id");

            // Unique composite index: A user can only be a member of a trip once
            entity.HasIndex(e => new { e.TripId, e.UserId })
                .IsUnique()
                .HasDatabaseName("ix_trip_members_trip_id_user_id");

            entity.HasIndex(e => e.UserId)
                .HasDatabaseName("ix_trip_members_user_id");
        });

        // ── 4. GroupMessage Entity Configuration ─────────────────────────────
        modelBuilder.Entity<GroupMessage>(entity =>
        {
            entity.ToTable("group_messages");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.TripId)
                .IsRequired()
                .HasColumnName("trip_id");

            entity.Property(e => e.SenderId)
                .IsRequired()
                .HasColumnName("sender_id");

            entity.Property(e => e.Text)
                .IsRequired()
                .HasColumnName("text");

            entity.Property(e => e.IsPinned)
                .IsRequired()
                .HasDefaultValue(false)
                .HasColumnName("is_pinned");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            // Relationships
            entity.HasOne(e => e.Trip)
                .WithMany(t => t.Messages)
                .HasForeignKey(e => e.TripId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_group_messages_trips_trip_id");

            entity.HasOne(e => e.Sender)
                .WithMany(u => u.SentMessages)
                .HasForeignKey(e => e.SenderId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_group_messages_user_profiles_sender_id");

            entity.HasIndex(e => new { e.TripId, e.CreatedAt })
                .HasDatabaseName("ix_group_messages_trip_id_created_at");
        });

        // ── 5. TripPoll Entity Configuration ─────────────────────────────────
        modelBuilder.Entity<TripPoll>(entity =>
        {
            entity.ToTable("trip_polls");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.TripId)
                .IsRequired()
                .HasColumnName("trip_id");

            entity.Property(e => e.CreatedById)
                .IsRequired()
                .HasColumnName("created_by_id");

            entity.Property(e => e.Question)
                .IsRequired()
                .HasMaxLength(300)
                .HasColumnName("question");

            entity.Property(e => e.IsClosed)
                .IsRequired()
                .HasDefaultValue(false)
                .HasColumnName("is_closed");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            // Relationships
            entity.HasOne(e => e.Trip)
                .WithMany(t => t.Polls)
                .HasForeignKey(e => e.TripId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_polls_trips_trip_id");

            entity.HasOne(e => e.CreatedBy)
                .WithMany(u => u.CreatedPolls)
                .HasForeignKey(e => e.CreatedById)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_trip_polls_user_profiles_created_by_id");

            entity.HasIndex(e => e.TripId)
                .HasDatabaseName("ix_trip_polls_trip_id");
        });

        // ── 6. PollOption Entity Configuration ───────────────────────────────
        modelBuilder.Entity<PollOption>(entity =>
        {
            entity.ToTable("poll_options");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.PollId)
                .IsRequired()
                .HasColumnName("poll_id");

            entity.Property(e => e.OptionText)
                .IsRequired()
                .HasMaxLength(200)
                .HasColumnName("option_text");

            entity.Property(e => e.Order)
                .IsRequired()
                .HasDefaultValue(0)
                .HasColumnName("order");

            // Relationships
            entity.HasOne(e => e.Poll)
                .WithMany(p => p.Options)
                .HasForeignKey(e => e.PollId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_poll_options_trip_polls_poll_id");

            entity.HasIndex(e => e.PollId)
                .HasDatabaseName("ix_poll_options_poll_id");
        });

        // ── 7. PollVote Entity Configuration ─────────────────────────────────
        modelBuilder.Entity<PollVote>(entity =>
        {
            entity.ToTable("poll_votes");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.PollId)
                .IsRequired()
                .HasColumnName("poll_id");

            entity.Property(e => e.OptionId)
                .IsRequired()
                .HasColumnName("option_id");

            entity.Property(e => e.UserId)
                .IsRequired()
                .HasColumnName("user_id");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            // Relationships
            entity.HasOne(e => e.Poll)
                .WithMany(p => p.Votes)
                .HasForeignKey(e => e.PollId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_poll_votes_trip_polls_poll_id");

            entity.HasOne(e => e.Option)
                .WithMany(o => o.Votes)
                .HasForeignKey(e => e.OptionId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_poll_votes_poll_options_option_id");

            entity.HasOne(e => e.User)
                .WithMany(u => u.PollVotes)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_poll_votes_user_profiles_user_id");

            // Unique composite index: A user can only vote once per poll
            entity.HasIndex(e => new { e.PollId, e.UserId })
                .IsUnique()
                .HasDatabaseName("ix_poll_votes_poll_id_user_id");

            entity.HasIndex(e => e.OptionId)
                .HasDatabaseName("ix_poll_votes_option_id");
        });

        // ── 7. Category Entity Configuration ─────────────────────────────────
        modelBuilder.Entity<Category>(entity =>
        {
            entity.ToTable("categories");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.Name)
                .IsRequired()
                .HasMaxLength(100)
                .HasColumnName("name");

            entity.Property(e => e.Slug)
                .IsRequired()
                .HasMaxLength(100)
                .HasColumnName("slug");

            entity.HasIndex(e => e.Slug)
                .IsUnique()
                .HasDatabaseName("ix_categories_slug");

            entity.Property(e => e.IsActive)
                .IsRequired()
                .HasDefaultValue(true)
                .HasColumnName("is_active");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            // Seed 20 Canonical Categories
            entity.HasData(
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000001"), Name = "Weekend Vacation", Slug = "weekend-vacation", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000002"), Name = "Family", Slug = "family", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000003"), Name = "Holiday", Slug = "holiday", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000004"), Name = "Honeymoon", Slug = "honeymoon", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000005"), Name = "Villas", Slug = "villas", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000006"), Name = "Beaches", Slug = "beaches", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000007"), Name = "Hill Station", Slug = "hill-station", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000008"), Name = "Adventure", Slug = "adventure", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000009"), Name = "Wildlife", Slug = "wildlife", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000010"), Name = "Nature", Slug = "nature", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000011"), Name = "Pilgrimage", Slug = "pilgrimage", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000012"), Name = "Cultural", Slug = "cultural", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000013"), Name = "Luxury", Slug = "luxury", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000014"), Name = "Budget", Slug = "budget", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000015"), Name = "Solo", Slug = "solo", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000016"), Name = "Group", Slug = "group", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000017"), Name = "Couple", Slug = "couple", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000018"), Name = "Road Trip", Slug = "road-trip", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000019"), Name = "International", Slug = "international", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Category { Id = Guid.Parse("10000000-0000-0000-0000-000000000020"), Name = "Domestic", Slug = "domestic", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) }
            );
        });

        // ── 8. TripCategory Entity Configuration ─────────────────────────────
        modelBuilder.Entity<TripCategory>(entity =>
        {
            entity.ToTable("trip_categories");

            // Composite Primary Key guarantees unique TripId + CategoryId
            entity.HasKey(e => new { e.TripId, e.CategoryId });

            entity.Property(e => e.TripId)
                .IsRequired()
                .HasColumnName("trip_id");

            entity.Property(e => e.CategoryId)
                .IsRequired()
                .HasColumnName("category_id");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_at");

            // Relationships
            entity.HasOne(e => e.Trip)
                .WithMany(t => t.TripCategories)
                .HasForeignKey(e => e.TripId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_categories_trips_trip_id");

            entity.HasOne(e => e.Category)
                .WithMany(c => c.TripCategories)
                .HasForeignKey(e => e.CategoryId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_categories_categories_category_id");

            entity.HasIndex(e => e.CategoryId)
                .HasDatabaseName("ix_trip_categories_category_id");
        });

        // ── 10. TripMemberLocation Entity Configuration ─────────────────────
        modelBuilder.Entity<TripMemberLocation>(entity =>
        {
            entity.ToTable("trip_member_locations");

            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id)
                .HasColumnName("id");

            entity.Property(e => e.TripId)
                .IsRequired()
                .HasColumnName("trip_id");

            entity.Property(e => e.UserId)
                .IsRequired()
                .HasColumnName("user_id");

            entity.Property(e => e.Latitude)
                .IsRequired()
                .HasColumnName("latitude");

            entity.Property(e => e.Longitude)
                .IsRequired()
                .HasColumnName("longitude");

            entity.Property(e => e.UpdatedAt)
                .HasColumnType("timestamp with time zone")
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("updated_at");

            // Relationships
            entity.HasOne(e => e.Trip)
                .WithMany(t => t.MemberLocations)
                .HasForeignKey(e => e.TripId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_member_locations_trips_trip_id");

            entity.HasOne(e => e.User)
                .WithMany(u => u.SharedLocations)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade)
                .HasConstraintName("fk_trip_member_locations_user_profiles_user_id");

            // Unique composite index: Each member has only one current location per trip
            entity.HasIndex(e => new { e.TripId, e.UserId })
                .IsUnique()
                .HasDatabaseName("ix_trip_member_locations_trip_id_user_id");

            entity.HasIndex(e => e.TripId)
                .HasDatabaseName("ix_trip_member_locations_trip_id");
        });
    }
}
