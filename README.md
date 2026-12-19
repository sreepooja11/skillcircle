# SkillCircle — Learn. Share. Connect. Grow.

A full-stack student skill-sharing platform built with **React + Vite**, **Node + Express**, **MongoDB Atlas (Mongoose)**, **Socket.IO**, **LiveKit**, **Cloudinary**, **JWT + bcrypt**, and **Lucide icons**.

## Project Layout

- `server.ts` / `server/` — Express API, Socket.IO real-time server, Mongoose schemas for all 16+ collections, LiveKit token service, Cloudinary upload service, auth & CSRF middleware, rate limiting, and Helmet headers.
- `src/` — Mobile-first React + Vite client with light/dark modes, bottom navigation bar (`Home`, `Search`, `Chat`, `Ads`, `Profile`), Notifications drawer, Settings, LiveKit Live Studio, and a separate Admin Moderation Portal.
- `.env.example` — Template for MongoDB Atlas, JWT, LiveKit, Cloudinary, and optional SMTP / Admin setup variables.

## Collections (MongoDB Atlas / Mongoose)

`Users`, `Skills`, `Posts`, `Comments`, `Likes`, `Chats`, `Messages`, `LiveSessions`, `Reminders`, `Follows`, `Reviews`, `Notifications`, `Reports`, `Blocks`, `SavedItems`, `Admins`, plus `Categories`, `Appeals`, `Announcements`, and `LearningRequests`.

## External Services Setup

### 1. MongoDB Atlas
1. Create a free cluster at https://cloud.mongodb.com.
2. Under **Database Access**, create a database user with Read/Write permissions.
3. Under **Network Access**, allow your server IP (or `0.0.0.0/0` for development).
4. Copy the connection string into `.env`:
   ```
   MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/skillcircle?retryWrites=true&w=majority"
   ```
   *Note:* When `MONGODB_URI` is unset during initial preview, SkillCircle automatically runs against a persistent local store (`data/skillcircle.json`) so every button and form works right away without crashing.

### 2. LiveKit (Real WebRTC Live Classes)
1. Create a project at https://cloud.livekit.io.
2. Set in `.env`:
   ```
   LIVEKIT_URL="wss://your-project.livekit.cloud"
   LIVEKIT_API_KEY="your_api_key"
   LIVEKIT_API_SECRET="your_api_secret"
   ```
   Until configured, the Live Room shows a setup notice for video/audio while real Socket.IO live chat, attendance, raise-hand, and consent controls remain operational.

### 3. Cloudinary (Images, Video & Voice Notes)
1. Sign up at https://console.cloudinary.com.
2. Set in `.env`:
   ```
   CLOUDINARY_CLOUD_NAME="your_cloud_name"
   CLOUDINARY_API_KEY="your_api_key"
   CLOUDINARY_API_SECRET="your_api_secret"
   ```
   Until configured, validated uploads (≤ 20 MB, strict MIME allowlist) are saved under `/uploads`.

### 4. JWT & First-Run Admin Account
Set a strong `JWT_SECRET` in `.env`. No default admin password is ever hardcoded. Open **Settings → Admin Portal** to claim the first administrator account (this one-time form locks permanently once claimed). Optionally set `ADMIN_SETUP_PASSWORD` in `.env` to protect the initial claim form.

## Install & Run

```bash
npm install
cp .env.example .env   # fill in your keys
npm run dev            # starts Express + Socket.IO + Vite on port 3000
```

Production build:

```bash
npm run build
npm start
```

## Phase-by-Phase Testing Steps

1. **Auth & UI**: Open Sign In → Create account (with photo, bio, unique username, optional college/branch/year). Verify email with the 6-digit code, log out, test Forgot Password, and toggle Light/Dark mode. Confirm email/phone do not appear on public profiles.
2. **DB, Posts & Search**: Publish a Skill Post and a Student-Created Promo (in Ads). Edit, like, comment, share, and save privately. Search across People, Posts, and Live & Upcoming with category, level, live now, upcoming, and available teacher filters.
3. **Chat, Live & Notifications**: Open Chat from a post/profile, send text, upload an image, record a voice note, test message requests and blocking (confirm blocked users cannot send messages). Schedule/start a Live Session, test LiveKit join, reminders, creator subscribe, raise-hand, live chat, and consent-based recording.
4. **Admin & Moderation**: Open **Settings → Admin Portal**, claim the first Admin account, review Reports, moderate Posts, verify a missed session (check the 5-strike live-only suspension rule while normal posts/chat stay active), submit and approve/reject an Appeal or technical-failure review, add a Category, and broadcast an Announcement.
