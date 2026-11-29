# StarWave Events - Cloud-Based Event Management Platform

Scalable event management system providing session scheduling, attendee ticket registration with QR verification, and promotional media delivery.

## Architecture

- Compute: Node.js / Express hosted on Amazon EC2 via AWS Elastic Beanstalk
- Storage: Amazon S3 bucket for posters, banners, and promotional media assets
- CDN: Amazon CloudFront distribution (`d30nf10rxw3cm5.cloudfront.net`) for low-latency media delivery
- Database: Amazon RDS MySQL with high-availability support (falls back to local SQLite engine)

## Local Domain Mapping (CloudFront Simulation)

To run and access the application via the CloudFront domain `https://d30nf10rxw3cm5.cloudfront.net/` without incurring cloud charges:

### 1. Map the domain in Windows

Open PowerShell as Administrator and run:

```powershell
Add-Content -Path "C:\Windows\System32\drivers\etc\hosts" -Value "`n127.0.0.1 d30nf10rxw3cm5.cloudfront.net"
```

### 2. Start the StarWave Platform

You can start the platform using `start-cms.bat`:

Double-click `start-cms.bat` or run in terminal:

```cmd
start-cms.bat
```

*(Alternatively: `cd starwave && npm run dev`)*

### 3. Open in Browser

Navigate to:
- Direct HTTPS: `https://d30nf10rxw3cm5.cloudfront.net/`
- Direct HTTP: `http://d30nf10rxw3cm5.cloudfront.net/` (or `http://d30nf10rxw3cm5.cloudfront.net:8080/`)

*Note: For HTTPS, browser may present a standard self-signed certificate warning for local development. Click Advanced -> Proceed to continue.*

### 4. Admin Sign In (Optional)

Click the **Sign In** button in the top navigation:
- Email: `admin@techinnovations.com` (or `admin@starwave.com`)
- Password: `Admin@12345`

## Environment Configuration

Configuration is managed via `.env`:

```env
PORT=8080
HTTPS_PORT=443
HTTP_PORT=80
NODE_ENV=development

AWS_REGION=us-east-1
S3_BUCKET_NAME=starwave-events-media-850287344536
CLOUDFRONT_DOMAIN=d30nf10rxw3cm5.cloudfront.net

# Optional Amazon RDS MySQL
RDS_HOSTNAME=
RDS_PORT=3306
RDS_DB_NAME=starwave
RDS_USERNAME=starwaveadmin
RDS_PASSWORD=

SQLITE_PATH=./starwave.db
```

## API Endpoints

- `GET /health` - Health check status
- `GET /api/cloud/status` - Cloud infrastructure metrics
- `GET /api/events` - Catalog of scheduled events
- `GET /api/events/:slug` - Event detail with session timetable
- `POST /api/events` - Register new event
- `DELETE /api/events/:id` - Remove event
- `GET /api/events/:id/schedules` - Event session tracks
- `POST /api/schedules` - Add session to timetable
- `DELETE /api/schedules/:id` - Delete session
- `GET /api/bookings` - List of ticket bookings
- `GET /api/bookings/:ref` - Verification lookup for booking reference
- `POST /api/bookings` - Attendee booking registration
- `PATCH /api/bookings/:id/cancel` - Cancel registration
- `GET /api/media` - S3 / CDN media asset listing
- `POST /api/media/upload` - Upload media file
- `POST /api/auth/login` - Administrator authentication
