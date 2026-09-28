using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace backend.Migrations
{
    /// <inheritdoc />
    public partial class AddMultipleTripCategories : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "categories",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    slug = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_categories", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "trip_categories",
                columns: table => new
                {
                    trip_id = table.Column<Guid>(type: "uuid", nullable: false),
                    category_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_trip_categories", x => new { x.trip_id, x.category_id });
                    table.ForeignKey(
                        name: "fk_trip_categories_trips_trip_id",
                        column: x => x.trip_id,
                        principalTable: "trips",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_trip_categories_categories_category_id",
                        column: x => x.category_id,
                        principalTable: "categories",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_categories_slug",
                table: "categories",
                column: "slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_trip_categories_category_id",
                table: "trip_categories",
                column: "category_id");

            migrationBuilder.Sql(@"
INSERT INTO categories (id, name, slug, is_active, created_at) VALUES
('10000000-0000-0000-0000-000000000001', 'Weekend Vacation', 'weekend-vacation', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000002', 'Family', 'family', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000003', 'Holiday', 'holiday', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000004', 'Honeymoon', 'honeymoon', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000005', 'Villas', 'villas', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000006', 'Beaches', 'beaches', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000007', 'Hill Station', 'hill-station', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000008', 'Adventure', 'adventure', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000009', 'Wildlife', 'wildlife', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000010', 'Nature', 'nature', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000011', 'Pilgrimage', 'pilgrimage', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000012', 'Cultural', 'cultural', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000013', 'Luxury', 'luxury', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000014', 'Budget', 'budget', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000015', 'Solo', 'solo', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000016', 'Group', 'group', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000017', 'Couple', 'couple', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000018', 'Road Trip', 'road-trip', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000019', 'International', 'international', true, CURRENT_TIMESTAMP),
('10000000-0000-0000-0000-000000000020', 'Domestic', 'domestic', true, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "trip_categories");

            migrationBuilder.DropTable(
                name: "categories");
        }
    }
}
