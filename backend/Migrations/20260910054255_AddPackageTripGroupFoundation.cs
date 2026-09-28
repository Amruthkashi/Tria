using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace backend.Migrations
{
    /// <inheritdoc />
    public partial class AddPackageTripGroupFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "join_code",
                table: "trips",
                type: "character varying(6)",
                maxLength: 6,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "group_messages",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    trip_id = table.Column<Guid>(type: "uuid", nullable: false),
                    sender_id = table.Column<Guid>(type: "uuid", nullable: false),
                    text = table.Column<string>(type: "text", nullable: false),
                    is_pinned = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_group_messages", x => x.id);
                    table.ForeignKey(
                        name: "fk_group_messages_trips_trip_id",
                        column: x => x.trip_id,
                        principalTable: "trips",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_group_messages_user_profiles_sender_id",
                        column: x => x.sender_id,
                        principalTable: "user_profiles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "trip_members",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    trip_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    role = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false, defaultValue: "Member"),
                    joined_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_trip_members", x => x.id);
                    table.ForeignKey(
                        name: "fk_trip_members_trips_trip_id",
                        column: x => x.trip_id,
                        principalTable: "trips",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_trip_members_user_profiles_user_id",
                        column: x => x.user_id,
                        principalTable: "user_profiles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "trip_polls",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    trip_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_by_id = table.Column<Guid>(type: "uuid", nullable: false),
                    question = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    is_closed = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_trip_polls", x => x.id);
                    table.ForeignKey(
                        name: "fk_trip_polls_trips_trip_id",
                        column: x => x.trip_id,
                        principalTable: "trips",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_trip_polls_user_profiles_created_by_id",
                        column: x => x.created_by_id,
                        principalTable: "user_profiles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "poll_options",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    poll_id = table.Column<Guid>(type: "uuid", nullable: false),
                    option_text = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    order = table.Column<int>(type: "integer", nullable: false, defaultValue: 0)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_poll_options", x => x.id);
                    table.ForeignKey(
                        name: "fk_poll_options_trip_polls_poll_id",
                        column: x => x.poll_id,
                        principalTable: "trip_polls",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "poll_votes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    poll_id = table.Column<Guid>(type: "uuid", nullable: false),
                    option_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_poll_votes", x => x.id);
                    table.ForeignKey(
                        name: "fk_poll_votes_poll_options_option_id",
                        column: x => x.option_id,
                        principalTable: "poll_options",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_poll_votes_trip_polls_poll_id",
                        column: x => x.poll_id,
                        principalTable: "trip_polls",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_poll_votes_user_profiles_user_id",
                        column: x => x.user_id,
                        principalTable: "user_profiles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_trips_join_code",
                table: "trips",
                column: "join_code",
                unique: true,
                filter: "join_code IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_group_messages_sender_id",
                table: "group_messages",
                column: "sender_id");

            migrationBuilder.CreateIndex(
                name: "ix_group_messages_trip_id_created_at",
                table: "group_messages",
                columns: new[] { "trip_id", "created_at" });

            migrationBuilder.CreateIndex(
                name: "ix_poll_options_poll_id",
                table: "poll_options",
                column: "poll_id");

            migrationBuilder.CreateIndex(
                name: "ix_poll_votes_option_id",
                table: "poll_votes",
                column: "option_id");

            migrationBuilder.CreateIndex(
                name: "ix_poll_votes_poll_id_user_id",
                table: "poll_votes",
                columns: new[] { "poll_id", "user_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_poll_votes_user_id",
                table: "poll_votes",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "ix_trip_members_trip_id_user_id",
                table: "trip_members",
                columns: new[] { "trip_id", "user_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_trip_members_user_id",
                table: "trip_members",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "IX_trip_polls_created_by_id",
                table: "trip_polls",
                column: "created_by_id");

            migrationBuilder.CreateIndex(
                name: "ix_trip_polls_trip_id",
                table: "trip_polls",
                column: "trip_id");

            // ── Data Backfill: Published/Active get 6-digit JoinCode, all get owner Admin member ──
            migrationBuilder.Sql(@"
DO $$
DECLARE
    r RECORD;
    new_code VARCHAR(6);
    code_exists BOOLEAN;
BEGIN
    -- 1. Backfill unique 6-digit numeric JoinCodes for Published and Active trips
    FOR r IN SELECT id FROM trips WHERE status IN ('Published', 'Active') AND join_code IS NULL LOOP
        LOOP
            new_code := LPAD((floor(random() * 900000) + 100000)::int::text, 6, '0');
            SELECT EXISTS (SELECT 1 FROM trips WHERE join_code = new_code) INTO code_exists;
            EXIT WHEN NOT code_exists;
        END LOOP;
        UPDATE trips SET join_code = new_code WHERE id = r.id;
    END LOOP;

    -- 2. Backfill owner as Admin TripMember for all existing trips
    INSERT INTO trip_members (id, trip_id, user_id, role, joined_at)
    SELECT
        gen_random_uuid(),
        t.id,
        t.owner_id,
        'Admin',
        COALESCE(t.created_at, CURRENT_TIMESTAMP)
    FROM trips t
    ON CONFLICT (trip_id, user_id) DO NOTHING;
END $$;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "group_messages");

            migrationBuilder.DropTable(
                name: "poll_votes");

            migrationBuilder.DropTable(
                name: "trip_members");

            migrationBuilder.DropTable(
                name: "poll_options");

            migrationBuilder.DropTable(
                name: "trip_polls");

            migrationBuilder.DropIndex(
                name: "ix_trips_join_code",
                table: "trips");

            migrationBuilder.DropColumn(
                name: "join_code",
                table: "trips");
        }
    }
}
