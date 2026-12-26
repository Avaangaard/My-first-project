# School Hub iOS

Native iPhone client for School Hub. This project is intentionally isolated from the existing web client at the repository root.

## Product boundaries

- The existing web application stays at the repository root and remains deployed independently through GitHub Pages.
- The native iOS application lives only under ios/.
- Both clients may use the existing Supabase project and its existing authentication, tables, RPCs, and Row Level Security policies.
- The iOS app does not load, embed, or depend on the web application.
- Do not move, rename, or rewrite root web files as part of iOS work.

## Stack

- SwiftUI, iOS 17+
- WidgetKit for Home Screen and Lock Screen widgets
- ActivityKit for Live Activities
- Supabase Swift SDK for authentication and database access
- App Group UserDefaults for a minimal, read-only widget snapshot
- XcodeGen to generate the Xcode project from project.yml

## Generate the Xcode project

On a Mac with Xcode installed:

1. Install XcodeGen: brew install xcodegen
2. From this directory run: xcodegen generate
3. Open SchoolHub.xcodeproj in Xcode.
4. Select the SchoolHub app target and configure the Apple development team.
5. Register the App Group identifier group.ru.schoolhub.shared for the App ID, then enable it for both the app and widget extension.
6. Confirm the Supabase URL and publishable key in Config/Secrets.xcconfig. Never put a service-role key in the app.
7. Build and run on an iPhone simulator or device.

The publishable key is intended for client use; all authorization must remain enforced by Supabase RLS. The app must never contain a service-role secret.

## Current implementation scope

This first native foundation includes:
- Existing Supabase project configuration using the public publishable key.
- Email/password sign-in and sign-up.
- Profile-based choice between personal schedule and shared class schedule.
- Weekly lesson loading from user_schedule_entries or schedule_entries.
- A shared, minimal widget snapshot.
- Small, medium, and large schedule widget layouts.
- A Live Activity presentation scaffold.
- A clear separation between the native client and root web files.

The current data adapter starts with the schedule and profile tables. Other web modules (calendar, notes, homework, chat, class management, owner tools, and notifications) must be ported in subsequent feature-specific steps after their exact schemas and RPC contracts are mapped.

## Data and privacy rules

- Personal schedule rows are read from user_schedule_entries only for the signed-in user and remain protected by existing RLS.
- Shared schedule rows are read from schedule_entries using the signed-in profile's class_name.
- The widget receives only the next-week schedule fields needed to render lessons; it never receives an access token or calls Supabase directly.
- Do not place chat content, personal notes, calendar descriptions, passwords, refresh tokens, or administrative data in the widget App Group.
- Sign-out clears the local widget snapshot and reloads widget timelines.
- No database migrations are required for this client foundation.

## Build and verification notes

The GitHub repository does not provide an Apple build environment. Xcode compilation, signing, simulator testing, App Group entitlement verification, and on-device widget validation must be completed on a Mac with Xcode. Web regression tests remain independent and should continue to run unchanged.

## Shared class access and security

Both the web and native clients use the same server-enforced class rules:
- A regular account can have one active class membership only.
- Joining an existing class uses an invite code and a platform approval request.
- Creating a class is a one-time request per account and requires platform approval.
- A user who requested a class becomes a regular `member`, never a class owner or moderator.
- Class roles, invites, approvals, and class administration remain under platform-owner control.

The security layer is enforced in PostgreSQL, not only in the interface:
- A restrictive account-active policy is added to RLS-protected tables and Storage objects.
- Repeated invalid invite codes are logged; eight failed attempts in fifteen minutes trigger a fifteen-minute automatic suspension.
- High-risk events create an in-app notification for the platform creator.
- Only the platform creator can inspect the security-event feed, apply a temporary suspension (5 minutes to 7 days), or lift a temporary suspension.
- Permanent blocks remain separate from temporary suspensions.

The owner sees security events in the web Control Center and in the native app's Security section. Alerts are in-app; APNs push delivery is not part of this implementation. A suspension blocks app data access through RLS and the access-check RPC, while the Auth account itself is retained.
