import os
from flask import Flask, render_template, request, redirect, url_for, session, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from datetime import datetime
import boto3
import pymysql

pymysql.install_as_MySQLdb()

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'dev-secret-key-change-me')

database_url = os.environ.get('DATABASE_URL', 'sqlite:///starwave.db')
if database_url.startswith('postgres://'):
    database_url = database_url.replace('postgres://', 'postgresql://', 1)
app.config['SQLALCHEMY_DATABASE_URI'] = database_url
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = '/tmp/uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

db = SQLAlchemy(app)

S3_BUCKET = os.environ.get('S3_BUCKET', '')
S3_REGION = os.environ.get('AWS_REGION', 'us-east-1')
s3_client = boto3.client('s3', region_name=S3_REGION) if S3_BUCKET else None


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Event(db.Model):
    __tablename__ = 'events'
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    date = db.Column(db.String(50), nullable=False)
    location = db.Column(db.String(200))
    poster_url = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Registration(db.Model):
    __tablename__ = 'registrations'
    id = db.Column(db.Integer, primary_key=True)
    event_id = db.Column(db.Integer, db.ForeignKey('events.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    registered_at = db.Column(db.DateTime, default=datetime.utcnow)


def ensure_database():
    from sqlalchemy import create_engine, text
    engine = create_engine(database_url)
    try:
        with engine.connect() as conn:
            conn.execute(text('SELECT 1'))
    except Exception:
        base_url = database_url.rsplit('/', 1)[0]
        db_name = database_url.rsplit('/', 1)[-1]
        admin_engine = create_engine(base_url)
        with admin_engine.connect() as conn:
            conn.execute(text('COMMIT'))
            conn.execute(text("CREATE DATABASE IF NOT EXISTS " + db_name))
            conn.execute(text('COMMIT'))


@app.route('/health')
def health():
    db_status = 'ok'
    try:
        db.session.execute(db.text('SELECT 1'))
    except Exception as exc:
        db_status = 'error: ' + str(exc)
    return jsonify({'status': 'ok', 'database': db_status}), 200


@app.route('/')
def index():
    events = Event.query.order_by(Event.created_at.desc()).all()
    return render_template('index.html', events=events)


@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        user = User.query.filter_by(username=username).first()
        if user and check_password_hash(user.password_hash, password):
            session['user_id'] = user.id
            session['username'] = user.username
            return redirect(url_for('index'))
        return render_template('login.html', error='Invalid credentials')
    return render_template('login.html')


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('index'))


@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form.get('username')
        email = request.form.get('email')
        password = request.form.get('password')
        if User.query.filter_by(username=username).first():
            return render_template('register.html', error='Username taken')
        user = User(username=username, email=email, password_hash=generate_password_hash(password))
        db.session.add(user)
        db.session.commit()
        return redirect(url_for('login'))
    return render_template('register.html')


@app.route('/events/<int:event_id>')
def event_detail(event_id):
    event = Event.query.get_or_404(event_id)
    return render_template('event.html', event=event)


@app.route('/events/<int:event_id>/book', methods=['POST'])
def book_event(event_id):
    if 'user_id' not in session:
        return redirect(url_for('login'))
    event = Event.query.get_or_404(event_id)
    existing = Registration.query.filter_by(event_id=event_id, user_id=session['user_id']).first()
    if not existing:
        registration = Registration(event_id=event_id, user_id=session['user_id'])
        db.session.add(registration)
        db.session.commit()
    return redirect(url_for('event_detail', event_id=event_id))


@app.route('/admin/upload', methods=['POST'])
def admin_upload():
    if 'user_id' not in session:
        return jsonify({'error': 'unauthorized'}), 401
    if 'file' not in request.files:
        return jsonify({'error': 'no file'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'no filename'}), 400
    filename = secure_filename(file.filename)
    if s3_client and S3_BUCKET:
        s3_client.upload_fileobj(file, S3_BUCKET, filename)
        url = 'https://{}.s3.{}.amazonaws.com/{}'.format(S3_BUCKET, S3_REGION, filename)
    else:
        os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
        file.save(os.path.join(app.config['UPLOAD_FOLDER'], filename))
        url = url_for('uploads', filename=filename)
    return jsonify({'url': url})


@app.route('/uploads/<path:filename>')
def uploads(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)


with app.app_context():
    ensure_database()
    db.create_all()
    if not Event.query.first():
        seed_events = [
            Event(title='Tech Summit 2027', description='Annual technology conference with keynotes and workshops.', date='2027-03-15', location='San Francisco, CA'),
            Event(title='Music Festival', description='Three-day music festival featuring local and international artists.', date='2027-06-20', location='Austin, TX'),
            Event(title='Business Expo', description='Networking expo for startups and investors.', date='2027-09-10', location='New York, NY'),
        ]
        for event in seed_events:
            db.session.add(event)
        db.session.commit()


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)), debug=os.environ.get('FLASK_DEBUG', 'false').lower() == 'true')
