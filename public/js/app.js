let allEvents = [];
let currentCategory = 'All';
let currentSearchTerm = '';
let activeEventForRegistration = null;

document.addEventListener('DOMContentLoaded', () => {
  init();
});

async function init() {
  updateAuthUI();
  await loadEvents();
  await loadBookingsTable();
  await loadMediaHub();
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach((l) => l.classList.remove('active'));

  const target = document.getElementById(`tab-${tabId}`);
  const btn = document.getElementById(`tab-btn-${tabId}`);
  if (target) target.classList.add('active');
  if (btn) btn.classList.add('active');

  if (tabId === 'schedules') populateScheduleEventDropdown();
  if (tabId === 'media') loadMediaHub();
  if (tabId === 'bookings') loadBookingsTable();
}

async function loadEvents() {
  try {
    const res = await fetch('/api/events');
    const data = await res.json();
    allEvents = Array.isArray(data) ? data : data.data || [];
    renderEvents();
    populateScheduleEventDropdown();
    populateUploadEventDropdown();
  } catch (err) {
    console.error('Failed to load events:', err);
  }
}

function renderEvents() {
  const container = document.getElementById('events-grid');
  if (!container) return;

  const filtered = allEvents.filter((ev) => {
    const matchesCategory = currentCategory === 'All' || ev.category === currentCategory;
    const term = currentSearchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      ev.title.toLowerCase().includes(term) ||
      ev.venue.toLowerCase().includes(term) ||
      (ev.tagline && ev.tagline.toLowerCase().includes(term));
    return matchesCategory && matchesSearch;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-state">No events match your search.</div>';
    return;
  }

  container.innerHTML = filtered
    .map((ev) => {
      const capacityPercent = Math.min(100, Math.round((ev.registered_count / ev.capacity) * 100));
      const poster = ev.poster_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80';
      const dateStr = new Date(ev.start_date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });

      return `
      <article class="event-card">
        <div class="event-poster-wrapper">
          <img src="${escapeHtml(poster)}" class="event-poster-img" alt="${escapeHtml(ev.title)}">
          <span class="event-category-badge">${escapeHtml(ev.category)}</span>
        </div>
        <div class="event-card-body">
          <h2 class="event-title">${escapeHtml(ev.title)}</h2>
          <p class="event-tagline">${escapeHtml(ev.tagline || '')}</p>
          <div class="event-meta">
            <span>${dateStr}</span>
            <span>&bull;</span>
            <span class="truncate">${escapeHtml(ev.venue)}</span>
          </div>
          <div class="capacity-tracker">
            <div class="capacity-label-row">
              <span>Spots booked</span>
              <span>${ev.registered_count} / ${ev.capacity} (${capacityPercent}%)</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" style="width: ${capacityPercent}%;"></div>
            </div>
          </div>
          <div class="event-card-footer">
            <div class="event-price">₹${parseFloat(ev.ticket_price).toFixed(2)}</div>
            <div class="card-actions">
              <button class="btn btn-secondary btn-sm" onclick="viewEventSchedule(${ev.id})">Agenda</button>
              <button class="btn btn-primary btn-sm" onclick="openRegisterModal(${ev.id})">Register</button>
            </div>
          </div>
        </div>
      </article>`;
    })
    .join('');
}

function filterCategory(category, btn) {
  currentCategory = category;
  document.querySelectorAll('.category-pills .pill-btn').forEach((p) => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderEvents();
}

function handleSearchInput() {
  currentSearchTerm = document.getElementById('event-search-input').value;
  renderEvents();
}

function openRegisterModal(eventId) {
  const ev = allEvents.find((e) => e.id === eventId);
  if (!ev) return;

  activeEventForRegistration = ev;
  document.getElementById('reg-event-id').value = ev.id;
  document.getElementById('reg-modal-title').textContent = `Register: ${ev.title}`;
  document.getElementById('reg-quantity').value = 1;
  document.getElementById('reg-ticket-tier').value = 'General';

  updateRegistrationPricing();
  openModal('registration-modal');
}

function updateRegistrationPricing() {
  if (!activeEventForRegistration) return;
  const qty = parseInt(document.getElementById('reg-quantity').value, 10) || 1;
  const tier = document.getElementById('reg-ticket-tier').value;

  let price = parseFloat(activeEventForRegistration.ticket_price) || 0;
  if (tier === 'VIP') price *= 1.6;
  if (tier === 'Student') price *= 0.5;

  document.getElementById('reg-total-price-display').textContent = `₹${(price * qty).toFixed(2)}`;
}

async function handleRegistrationSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('reg-submit-btn');
  btn.disabled = true;

  try {
    const payload = {
      event_id: document.getElementById('reg-event-id').value,
      full_name: document.getElementById('reg-full-name').value,
      email: document.getElementById('reg-email').value,
      company: document.getElementById('reg-company').value,
      phone: document.getElementById('reg-phone').value,
      ticket_tier: document.getElementById('reg-ticket-tier').value,
      quantity: document.getElementById('reg-quantity').value
    };

    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Registration failed');
      return;
    }

    closeModal('registration-modal');
    document.getElementById('registration-form').reset();
    renderPassModal(data);
    await loadEvents();
    await loadBookingsTable();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
  }
}

function renderPassModal(data) {
  const container = document.getElementById('pass-modal-body');
  container.innerHTML = `
    <div class="ticket-pass">
      <div class="ticket-header">
        <strong>STARWAVE PASS</strong>
        <span class="ticket-ref">${escapeHtml(data.bookingRef)}</span>
      </div>
      <div class="ticket-body">
        <div class="ticket-info">
          <h3>${escapeHtml(data.eventTitle)}</h3>
          <p>${escapeHtml(data.attendeeName)}</p>
          <div class="ticket-meta">
            <div>Tier: <strong>${escapeHtml(data.ticketTier)}</strong></div>
            <div>Quantity: <strong>${data.quantity}</strong></div>
            <div>Paid: <strong>₹${data.totalPrice}</strong></div>
          </div>
        </div>
        <div class="ticket-qr">
          <img src="${data.qrCodeDataUrl}" alt="QR Code">
        </div>
      </div>
    </div>
    <div class="modal-actions" style="margin-top: 1.5rem;">
      <button class="btn btn-secondary" onclick="window.print()">Print</button>
      <button class="btn btn-primary" onclick="closeModal('pass-modal')">Close</button>
    </div>`;
  openModal('pass-modal');
}

async function lookupBookingPass() {
  const ref = document.getElementById('booking-ref-search').value.trim();
  if (!ref) return;

  try {
    const res = await fetch(`/api/bookings/${encodeURIComponent(ref)}`);
    if (!res.ok) {
      alert('Booking not found');
      return;
    }

    const b = await res.json();
    const container = document.getElementById('verified-pass-container');
    container.style.display = 'block';
    container.innerHTML = `
      <div class="ticket-pass">
        <div class="ticket-header">
          <strong>STARWAVE PASS</strong>
          <span class="ticket-ref">${escapeHtml(b.booking_ref)}</span>
        </div>
        <div class="ticket-body">
          <div class="ticket-info">
            <h3>${escapeHtml(b.event_title)}</h3>
            <p>${escapeHtml(b.attendee_name)} (${escapeHtml(b.attendee_email)})</p>
            <div class="ticket-meta">
              <div>Tier: <strong>${escapeHtml(b.ticket_tier)}</strong></div>
              <div>Venue: <strong>${escapeHtml(b.venue)}</strong></div>
              <div>Status: <strong>${escapeHtml(b.payment_status)}</strong></div>
            </div>
          </div>
          <div class="ticket-qr">
            <img src="${b.qr_code_data}" alt="QR Code">
          </div>
        </div>
      </div>`;
    container.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    alert(err.message);
  }
}

async function loadBookingsTable() {
  try {
    const res = await fetch('/api/bookings');
    const data = await res.json();
    const bookings = Array.isArray(data) ? data : data.data || [];
    const tbody = document.getElementById('bookings-table-body');

    if (bookings.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">No bookings found.</td></tr>';
      return;
    }

    tbody.innerHTML = bookings
      .map((b) => {
        const isCancelled = b.payment_status === 'Cancelled';
        return `
        <tr>
          <td><code>${escapeHtml(b.booking_ref)}</code></td>
          <td>${escapeHtml(b.attendee_name)}</td>
          <td>${escapeHtml(b.attendee_email)}</td>
          <td>${escapeHtml(b.event_title)}</td>
          <td>${escapeHtml(b.ticket_tier)}</td>
          <td>${b.quantity}</td>
          <td>₹${parseFloat(b.total_price).toFixed(2)}</td>
          <td><span class="status-badge ${isCancelled ? 'status-cancelled' : 'status-confirmed'}">${escapeHtml(b.payment_status)}</span></td>
          <td>
            ${isCancelled ? '' : `<button class="btn btn-secondary btn-xs" onclick="cancelBooking(${b.id})">Cancel</button>`}
          </td>
        </tr>`;
      })
      .join('');
  } catch (err) {
    console.error('Failed to load bookings:', err);
  }
}

async function cancelBooking(id) {
  if (!confirm('Cancel this booking?')) return;
  try {
    const res = await fetch(`/api/bookings/${id}/cancel`, { method: 'PATCH' });
    if (res.ok) {
      await loadEvents();
      await loadBookingsTable();
    }
  } catch (err) {
    alert(err.message);
  }
}

function populateScheduleEventDropdown() {
  const select = document.getElementById('schedule-event-select');
  if (!select) return;

  const current = select.value;
  select.innerHTML = allEvents.map((ev) => `<option value="${ev.id}">${escapeHtml(ev.title)}</option>`).join('');

  if (current && allEvents.some((e) => e.id == current)) {
    select.value = current;
  } else if (allEvents.length > 0) {
    select.value = allEvents[0].id;
  }

  if (select.value) loadEventSchedules(select.value);
}

function viewEventSchedule(eventId) {
  switchTab('schedules');
  const select = document.getElementById('schedule-event-select');
  if (select) {
    select.value = eventId;
    loadEventSchedules(eventId);
  }
}

async function loadEventSchedules(eventId) {
  const container = document.getElementById('schedule-timeline-container');
  if (!container) return;

  try {
    const res = await fetch(`/api/events/${eventId}/schedules`);
    const data = await res.json();
    const schedules = Array.isArray(data) ? data : data.data || [];

    if (schedules.length === 0) {
      container.innerHTML = '<div class="empty-state">No sessions scheduled for this event yet.</div>';
      return;
    }

    container.innerHTML = schedules
      .map(
        (s) => `
      <div class="session-card">
        <div class="session-info">
          <div class="session-header">
            <span class="session-track">${escapeHtml(s.track_name || 'General')}</span>
            <span class="session-room">${escapeHtml(s.location_room || 'Main Room')}</span>
          </div>
          <h3 class="session-title">${escapeHtml(s.session_title)}</h3>
          <p class="session-desc">${escapeHtml(s.description || '')}</p>
          <div class="session-speaker">${escapeHtml(s.speaker_name || 'TBA')} ${s.speaker_role ? `&bull; ${escapeHtml(s.speaker_role)}` : ''}</div>
        </div>
        <div class="session-time">
          <span>${escapeHtml(s.start_time)} - ${escapeHtml(s.end_time)}</span>
          <button class="btn btn-secondary btn-xs" onclick="deleteSession(${s.id}, ${eventId})">Delete</button>
        </div>
      </div>`
      )
      .join('');
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Failed to load schedule.</div>`;
  }
}

function openAddSessionModal() {
  const select = document.getElementById('schedule-event-select');
  const eventId = select ? select.value : allEvents[0]?.id || 1;
  document.getElementById('session-event-id').value = eventId;
  openModal('add-session-modal');
}

async function handleAddSessionSubmit(e) {
  e.preventDefault();
  const eventId = document.getElementById('session-event-id').value;

  const payload = {
    event_id: eventId,
    session_title: document.getElementById('session-title-input').value,
    track_name: document.getElementById('session-track-input').value,
    location_room: document.getElementById('session-room-input').value,
    speaker_name: document.getElementById('session-speaker-input').value,
    speaker_role: document.getElementById('session-role-input').value,
    start_time: document.getElementById('session-start-time').value,
    end_time: document.getElementById('session-end-time').value,
    description: document.getElementById('session-desc-input').value
  };

  try {
    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      closeModal('add-session-modal');
      document.getElementById('add-session-form').reset();
      loadEventSchedules(eventId);
    }
  } catch (err) {
    alert(err.message);
  }
}

async function deleteSession(sessionId, eventId) {
  if (!confirm('Delete session?')) return;
  try {
    const res = await fetch(`/api/schedules/${sessionId}`, { method: 'DELETE' });
    if (res.ok) loadEventSchedules(eventId);
  } catch (err) {
    alert(err.message);
  }
}

function openCreateEventModal() {
  openModal('create-event-modal');
}

async function handleCreateEventSubmit(e) {
  e.preventDefault();
  const payload = {
    title: document.getElementById('new-event-title').value,
    tagline: document.getElementById('new-event-tagline').value,
    category: document.getElementById('new-event-category').value,
    venue: document.getElementById('new-event-venue').value,
    start_date: document.getElementById('new-event-start').value,
    end_date: document.getElementById('new-event-end').value,
    capacity: document.getElementById('new-event-capacity').value,
    ticket_price: document.getElementById('new-event-price').value,
    poster_url: document.getElementById('new-event-poster').value,
    description: document.getElementById('new-event-desc').value
  };

  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      closeModal('create-event-modal');
      document.getElementById('create-event-form').reset();
      await loadEvents();
      switchTab('events');
    }
  } catch (err) {
    alert(err.message);
  }
}

function populateUploadEventDropdown() {
  const select = document.getElementById('upload-event-id-select');
  if (!select) return;
  select.innerHTML =
    '<option value="">General Media</option>' +
    allEvents.map((ev) => `<option value="${ev.id}">${escapeHtml(ev.title)}</option>`).join('');
}

async function loadMediaHub() {
  const grid = document.getElementById('media-assets-grid');
  if (!grid) return;

  try {
    const [mediaRes, statsRes] = await Promise.all([fetch('/api/media'), fetch('/api/media/s3-stats')]);

    const media = await mediaRes.json();
    const stats = await statsRes.json();

    document.getElementById('media-s3-bucket-name').textContent = stats.bucket || '-';
    document.getElementById('media-s3-region-text').textContent = stats.region || '-';
    const mb = stats.totalBytes ? (stats.totalBytes / (1024 * 1024)).toFixed(2) + ' MB' : '0 MB';
    document.getElementById('media-storage-mb').textContent = mb;
    document.getElementById('media-objects-count').textContent = `${stats.count || 0} items`;

    const assets = Array.isArray(media) ? media : media.data || [];
    if (assets.length === 0) {
      grid.innerHTML = '<div class="empty-state">No media uploaded yet.</div>';
      return;
    }

    grid.innerHTML = assets
      .map((m) => {
        const isVideo = m.file_type && m.file_type.startsWith('video');
        const url = m.cdn_url || m.s3_url;
        const sizeMb = (m.file_size / (1024 * 1024)).toFixed(2);

        return `
        <div class="media-card">
          <div class="media-preview">
            ${isVideo ? `<video src="${escapeHtml(url)}" controls></video>` : `<img src="${escapeHtml(url)}" alt="">`}
          </div>
          <div class="media-card-body">
            <div class="media-card-title">${escapeHtml(m.title)}</div>
            <div class="media-card-meta">${escapeHtml(m.file_type)} &bull; ${sizeMb} MB</div>
          </div>
        </div>`;
      })
      .join('');
  } catch (err) {
    console.error('Failed to load media:', err);
  }
}

function openMediaUploadModal() {
  openModal('upload-media-modal');
}

async function handleMediaUploadSubmit(e) {
  e.preventDefault();
  const fileInput = document.getElementById('upload-file-input');
  if (!fileInput.files.length) return;

  const formData = new FormData();
  formData.append('mediaFile', fileInput.files[0]);
  formData.append('title', document.getElementById('upload-asset-title').value);
  formData.append('event_id', document.getElementById('upload-event-id-select').value);

  const btn = document.getElementById('upload-submit-btn');
  btn.disabled = true;

  try {
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      body: formData
    });

    if (res.ok) {
      closeModal('upload-media-modal');
      document.getElementById('upload-media-form').reset();
      await loadMediaHub();
    } else {
      const err = await res.json();
      alert(err.error || 'Upload failed');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
  }
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('active');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function openAdminLoginModal() {
  openModal('login-modal');
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const statusEl = document.getElementById('login-status-msg');
  const btn = document.getElementById('login-submit-btn');

  btn.disabled = true;
  statusEl.style.display = 'none';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      localStorage.setItem('sw_auth_user', JSON.stringify(data.user));
      updateAuthUI();
      closeModal('login-modal');
    } else {
      statusEl.textContent = data.error || 'Invalid credentials';
      statusEl.style.color = '#ef4444';
      statusEl.style.display = 'block';
    }
  } catch (err) {
    statusEl.textContent = 'Connection error: ' + err.message;
    statusEl.style.color = '#ef4444';
    statusEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
}

function updateAuthUI() {
  const user = JSON.parse(localStorage.getItem('sw_auth_user') || 'null');
  const loginBtn = document.getElementById('admin-login-btn');
  if (!loginBtn) return;
  if (user) {
    loginBtn.textContent = `${user.name} (${user.role})`;
    loginBtn.onclick = () => {
      if (confirm(`Signed in as ${user.email}. Sign out?`)) {
        localStorage.removeItem('sw_auth_user');
        updateAuthUI();
      }
    };
  } else {
    loginBtn.textContent = 'Sign In';
    loginBtn.onclick = openAdminLoginModal;
  }
}
