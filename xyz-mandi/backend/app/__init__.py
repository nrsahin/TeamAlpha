import click
from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from .config import Config
from .models import db

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    db.init_app(app)
    JWTManager(app)
    CORS(app, origins=app.config["FRONTEND_ORIGIN"], supports_credentials=True)
    from .routes import auth, data
    app.register_blueprint(auth.bp); app.register_blueprint(data.bp)

    @app.errorhandler(404)
    def nf(e): return jsonify(error="Not found"), 404
    @app.errorhandler(500)
    def err(e): return jsonify(error="Server error"), 500

    @app.cli.command("seed")
    def seed_cmd():
        from seed.seed import run
        run(); click.echo("Seeded demo data.")
    return app
