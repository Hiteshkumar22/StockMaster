"""StockMaster Flask Application Factory and REST API Entrypoint."""

from flask import Flask, jsonify
from flask_cors import CORS
from pymongo.errors import PyMongoError

from backend.config import Config
from backend.database import get_client
from backend.routes.alert_routes import alert_bp
from backend.routes.audit_routes import audit_bp
from backend.routes.auth_routes import auth_bp
from backend.routes.category_routes import category_bp
from backend.routes.dashboard_routes import dashboard_bp
from backend.routes.finance_routes import finance_bp
from backend.routes.inventory_routes import inventory_bp
from backend.routes.pos_routes import pos_bp
from backend.routes.product_routes import product_bp
from backend.routes.purchase_order_routes import po_bp
from backend.routes.report_routes import report_bp
from backend.routes.settings_routes import settings_bp
from backend.routes.supplier_portal_routes import supplier_portal_bp
from backend.routes.supplier_routes import supplier_bp
from backend.utils.validators import ApiError


def create_app():
    """Build and configure the Flask application instance."""
    app = Flask(__name__)
    app.debug = not Config.IS_PRODUCTION

    CORS(
        app,
        resources={r"/api/*": {"origins": Config.CORS_ORIGINS if Config.CORS_ORIGINS else "*"}},
        supports_credentials=False,
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    # Register modular API blueprints
    for bp in (
        auth_bp,
        dashboard_bp,
        product_bp,
        inventory_bp,
        category_bp,
        supplier_bp,
        po_bp,
        alert_bp,
        report_bp,
        audit_bp,
        settings_bp,
        supplier_portal_bp,
        pos_bp,
        finance_bp,
    ):
        app.register_blueprint(bp)

    @app.route("/api/health", methods=["GET"])
    def health_check():
        """Verify API liveness and MongoDB Atlas connectivity safely."""
        db_status = "not_configured"
        if Config.MONGO_URI:
            try:
                get_client().admin.command("ping")
                db_status = "connected"
            except Exception:
                db_status = "unreachable"
        return jsonify(
            {
                "service": "StockMaster API",
                "status": "ok",
                "database": db_status,
                "jwt_configured": Config.JWT_SECRET_CONFIGURED,
                "demo_mode": Config.ALLOW_DEMO_MODE,
                "debug": bool(app.debug),
                "environment": "production" if Config.IS_PRODUCTION else Config.FLASK_ENV,
            }
        )

    @app.errorhandler(ApiError)
    def handle_api_error(err):
        return (
            jsonify(
                {
                    "error": err.message,
                    "code": err.code,
                    "details": err.details,
                }
            ),
            err.status_code,
        )

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"error": "Requested API endpoint was not found.", "code": "NOT_FOUND"}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return jsonify({"error": "HTTP method not allowed on this endpoint.", "code": "METHOD_NOT_ALLOWED"}), 405

    @app.errorhandler(PyMongoError)
    def handle_db_error(_err):
        return jsonify({"error": "Database operation failed. Please try again.", "code": "DATABASE_ERROR"}), 500

    @app.errorhandler(Exception)
    def handle_unexpected_error(_err):
        return jsonify({"error": "An unexpected server error occurred.", "code": "INTERNAL_ERROR"}), 500

    return app


app = create_app()

if __name__ == "__main__":
    import os

    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=not Config.IS_PRODUCTION)
