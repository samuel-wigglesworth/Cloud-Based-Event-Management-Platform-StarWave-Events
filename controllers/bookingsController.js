const { query } = require('../config/database');
const QRCode = require('qrcode');

async function createBooking(req, res) {
  try {
    const { event_id, full_name, email, company, phone, ticket_tier, quantity } = req.body;

    if (!event_id || !full_name || !email) {
      return res.status(400).json({ error: 'event_id, full_name, and email are required' });
    }

    const events = await query('SELECT * FROM events WHERE id = ?', [event_id]);
    if (!events || events.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = events[0];
    const qty = parseInt(quantity, 10) || 1;

    if (event.registered_count + qty > event.capacity) {
      return res.status(400).json({
        error: `Only ${Math.max(0, event.capacity - event.registered_count)} spots remaining`
      });
    }

    let attendeeId;
    const existing = await query('SELECT id FROM attendees WHERE email = ?', [email.trim().toLowerCase()]);
    if (existing && existing.length > 0) {
      attendeeId = existing[0].id;
      await query('UPDATE attendees SET full_name = ?, company = ?, phone = ? WHERE id = ?', [
        full_name,
        company || '',
        phone || '',
        attendeeId
      ]);
    } else {
      const attResult = await query(
        'INSERT INTO attendees (full_name, email, company, phone) VALUES (?, ?, ?, ?)',
        [full_name, email.trim().toLowerCase(), company || '', phone || '']
      );
      attendeeId = attResult.insertId;
    }

    let basePrice = parseFloat(event.ticket_price) || 0;
    const tier = ticket_tier || 'General';
    if (tier === 'VIP') basePrice *= 1.6;
    if (tier === 'Student') basePrice *= 0.5;
    const totalPrice = (basePrice * qty).toFixed(2);

    const bookingRef = `SW-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const qrPayload = JSON.stringify({
      ref: bookingRef,
      event: event.title,
      name: full_name,
      tier,
      qty
    });
    const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 1,
      width: 240
    });

    const bookResult = await query(
      `INSERT INTO bookings (booking_ref, event_id, attendee_id, ticket_tier, quantity, total_price, payment_status, qr_code_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [bookingRef, event.id, attendeeId, tier, qty, totalPrice, 'Confirmed', qrCodeDataUrl]
    );

    await query('UPDATE events SET registered_count = registered_count + ? WHERE id = ?', [qty, event.id]);

    res.status(201).json({
      id: bookResult.insertId,
      bookingRef,
      eventTitle: event.title,
      attendeeName: full_name,
      attendeeEmail: email,
      ticketTier: tier,
      quantity: qty,
      totalPrice,
      qrCodeDataUrl
    });
  } catch (err) {
    console.error('Failed to create booking:', err);
    res.status(500).json({ error: err.message });
  }
}

async function getBookings(req, res) {
  try {
    const { event_id } = req.query;
    let sql = `
      SELECT b.id, b.booking_ref, b.ticket_tier, b.quantity, b.total_price, b.payment_status, b.created_at,
             e.id AS event_id, e.title AS event_title, e.start_date, e.venue,
             a.id AS attendee_id, a.full_name AS attendee_name, a.email AS attendee_email, a.company
      FROM bookings b
      JOIN events e ON b.event_id = e.id
      JOIN attendees a ON b.attendee_id = a.id
    `;
    const params = [];
    if (event_id) {
      sql += ' WHERE b.event_id = ?';
      params.push(event_id);
    }
    sql += ' ORDER BY b.created_at DESC';

    const bookings = await query(sql, params);
    res.json(bookings);
  } catch (err) {
    console.error('Failed to fetch bookings:', err);
    res.status(500).json({ error: err.message });
  }
}

async function getBookingByRef(req, res) {
  try {
    const { ref } = req.params;
    const sql = `
      SELECT b.*, e.title AS event_title, e.start_date, e.venue, e.poster_url,
             a.full_name AS attendee_name, a.email AS attendee_email, a.company
      FROM bookings b
      JOIN events e ON b.event_id = e.id
      JOIN attendees a ON b.attendee_id = a.id
      WHERE b.booking_ref = ?
    `;
    const results = await query(sql, [ref]);
    if (!results || results.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    res.json(results[0]);
  } catch (err) {
    console.error('Failed to fetch booking:', err);
    res.status(500).json({ error: err.message });
  }
}

async function cancelBooking(req, res) {
  try {
    const { id } = req.params;
    const bookings = await query('SELECT * FROM bookings WHERE id = ?', [id]);
    if (!bookings || bookings.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = bookings[0];
    await query('UPDATE bookings SET payment_status = ? WHERE id = ?', ['Cancelled', id]);
    await query('UPDATE events SET registered_count = MAX(0, registered_count - ?) WHERE id = ?', [
      booking.quantity,
      booking.event_id
    ]);

    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to cancel booking:', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  createBooking,
  getBookings,
  getBookingByRef,
  cancelBooking
};
