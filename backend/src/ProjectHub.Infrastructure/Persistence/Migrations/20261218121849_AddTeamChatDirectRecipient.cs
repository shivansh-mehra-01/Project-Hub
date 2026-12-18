using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTeamChatDirectRecipient : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "RecipientUserId",
                table: "TeamMessages",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_TeamMessages_RecipientUserId",
                table: "TeamMessages",
                column: "RecipientUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_TeamMessages_UserAccounts_RecipientUserId",
                table: "TeamMessages",
                column: "RecipientUserId",
                principalTable: "UserAccounts",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TeamMessages_UserAccounts_RecipientUserId",
                table: "TeamMessages");

            migrationBuilder.DropIndex(
                name: "IX_TeamMessages_RecipientUserId",
                table: "TeamMessages");

            migrationBuilder.DropColumn(
                name: "RecipientUserId",
                table: "TeamMessages");
        }
    }
}
