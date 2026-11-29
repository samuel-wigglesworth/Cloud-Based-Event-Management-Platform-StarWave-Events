const { query } = require('../config/database');
const QRCode = require('qrcode');

async function seedInitialData() {
  const existing = await query('SELECT COUNT(*) as count FROM events');
  if (existing[0]?.count > 0) return;

  const eventsData = [
    {
      slug: 'tech-summit-2026',
      title: 'Global Tech Summit 2026',
      tagline: 'Cloud Architecture & Distributed Systems',
      description: 'Annual conference covering scalable backend patterns, cloud infrastructure, and modern deployment practices.',
      category: 'Technology',
      venue: 'Metropolitan Center, New York',
      start_date: '2026-11-15 09:00:00',
      end_date: '2026-11-17 18:00:00',
      capacity: 1500,
      registered_count: 820,
      ticket_price: 2999.0,
      status: 'Open',
      poster_url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
      video_url: 'https://www.w3schools.com/html/mov_bbb.mp4'
    },
    {
      slug: 'pulsewave-fest-2026',
      title: 'PulseWave Electronic Music Festival',
      tagline: 'Live audio visual performances',
      description: 'Three-day electronic music and media arts festival featuring stage design, live audio sets, and interactive installations.',
      category: 'Entertainment',
      venue: 'Bayfront Amphitheater, Miami, FL',
      start_date: '2026-12-04 14:00:00',
      end_date: '2026-12-06 23:59:00',
      capacity: 5000,
      registered_count: 3420,
      ticket_price: 1499.0,
      status: 'Open',
      poster_url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
      video_url: 'https://www.w3schools.com/html/movie.mp4'
    },
    {
      slug: 'cloudscale-devops-2026',
      title: 'CloudScale DevOps Conference',
      tagline: 'Automation, High Availability & Infrastructure',
      description: 'Hands-on technical talks and case studies covering container pipelines, multi-region failover, and operational monitoring.',
      category: 'Cloud Engineering',
      venue: 'Moscone Center, San Francisco, CA',
      start_date: '2026-11-28 08:30:00',
      end_date: '2026-11-30 17:30:00',
      capacity: 2000,
      registered_count: 1450,
      ticket_price: 3499.0,
      status: 'Open',
      poster_url: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
      video_url: 'https://www.w3schools.com/html/mov_bbb.mp4'
    },
    {
      slug: 'nextgen-data-systems-2026',
      title: 'Data Systems & Reliability Summit',
      tagline: 'Distributed Storage & High-Throughput Pipelines',
      description: 'Technical conference covering event streaming architectures, low-latency datastores, and large-scale data engineering in production environments.',
      category: 'Data Systems',
      venue: 'Seattle Convention Center, Seattle, WA',
      start_date: '2026-12-10 09:30:00',
      end_date: '2026-12-12 18:00:00',
      capacity: 1200,
      registered_count: 910,
      ticket_price: 2499.0,
      status: 'Open',
      poster_url: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80',
      video_url: 'https://www.w3schools.com/html/movie.mp4'
    }
  ];

  for (const ev of eventsData) {
    const res = await query(
      `INSERT INTO events (slug, title, tagline, description, category, venue, start_date, end_date, capacity, registered_count, ticket_price, status, poster_url, video_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ev.slug,
        ev.title,
        ev.tagline,
        ev.description,
        ev.category,
        ev.venue,
        ev.start_date,
        ev.end_date,
        ev.capacity,
        ev.registered_count,
        ev.ticket_price,
        ev.status,
        ev.poster_url,
        ev.video_url
      ]
    );

    const eventId = res.insertId;

    if (ev.slug === 'tech-summit-2026') {
      await query(
        `INSERT INTO schedules (event_id, track_name, session_title, speaker_name, speaker_role, start_time, end_time, location_room, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          'Track A',
          'Deploying Node.js at Scale on AWS',
          'Priya Nair',
          'Infrastructure Lead',
          '09:30',
          '10:45',
          'Hall 1',
          'Architectural patterns for high-throughput web applications.'
        ]
      );
      await query(
        `INSERT INTO schedules (event_id, track_name, session_title, speaker_name, speaker_role, start_time, end_time, location_room, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          'Track B',
          'RDS High-Availability Configurations',
          'Arjun Mehta',
          'Database Engineer',
          '11:15',
          '12:30',
          'Room 102',
          'Read replicas, connection pooling, and automated failover.'
        ]
      );
    } else {
      await query(
        `INSERT INTO schedules (event_id, track_name, session_title, speaker_name, speaker_role, start_time, end_time, location_room, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          'Main Stage',
          'Opening Keynote',
          'Organizing Committee',
          'Event Host',
          '09:00',
          '10:15',
          'Auditorium',
          'Welcome address and event schedule walkthrough.'
        ]
      );
    }
  }

  const attendees = [
    { name: 'Aanya Sharma', email: 'aanya.sharma@example.com', company: 'Tech Mahindra', phone: '+91-98765-0192' },
    { name: 'Rohan Verma', email: 'rohan.verma@example.org', company: 'Infosys', phone: '+91-98765-0843' }
  ];

  for (let i = 0; i < attendees.length; i++) {
    const att = attendees[i];
    const attRes = await query(
      'INSERT INTO attendees (full_name, email, company, phone) VALUES (?, ?, ?, ?)',
      [att.name, att.email, att.company, att.phone]
    );

    const ref = `SW-2026-${1001 + i}`;
    const qrData = JSON.stringify({ ref, name: att.name, tier: 'General' });
    const qrCode = await QRCode.toDataURL(qrData);

    await query(
      `INSERT INTO bookings (booking_ref, event_id, attendee_id, ticket_tier, quantity, total_price, payment_status, qr_code_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [ref, 1, attRes.insertId, 'General', 1, 2999.0, 'Confirmed', qrCode]
    );
  }
}

module.exports = { seedInitialData };
