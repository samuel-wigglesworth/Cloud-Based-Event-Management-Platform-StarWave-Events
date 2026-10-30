# StarWave Events

Event management platform with schedule tracking, registrations, and promotional media storage.

## Features

- Event catalog with search and category filters
- Multi-track session schedules
- Attendee registration with printable QR-coded passes
- Promotional media uploads to Amazon S3 (with optional CloudFront CDN)
- SQLite database by default, with automatic MySQL/RDS support if configured

## Setup

```bash
npm install
npm run dev
```

The app will start on port 8080 (or `PORT` from `.env`).

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```
PORT=8080
AWS_REGION=us-east-1
S3_BUCKET_NAME=your-bucket-name
CLOUDFRONT_DOMAIN=

# Optional RDS MySQL configuration (falls back to local SQLite if omitted)
RDS_HOSTNAME=
RDS_PORT=3306
RDS_DB_NAME=starwave
RDS_USERNAME=starwaveadmin
RDS_PASSWORD=
```

## API

- `GET /health` - Health check
- `GET /api/events` - List events
- `GET /api/events/:slug` - Single event details
- `POST /api/events` - Create event
- `DELETE /api/events/:id` - Delete event
- `GET /api/events/:id/schedules` - Event schedule
- `POST /api/schedules` - Add session
- `DELETE /api/schedules/:id` - Delete session
- `GET /api/bookings` - List registrations
- `GET /api/bookings/:ref` - Find registration by reference
- `POST /api/bookings` - Register for an event
- `PATCH /api/bookings/:id/cancel` - Cancel registration
- `GET /api/media` - List uploaded assets
- `POST /api/media/upload` - Upload file to S3
