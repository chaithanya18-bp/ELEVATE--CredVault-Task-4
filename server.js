
const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// Database connection
const db = new sqlite3.Database(
    path.join(__dirname, "database.db"),
    (err) => {
        if (err) {
            console.error("Database connection error:", err.message);
        } else {
            console.log("SQLite database connected");
        }
    }
);

// Create database tables
db.serialize(() => {

    db.run(`
        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            applicationId TEXT UNIQUE,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            gender TEXT NOT NULL,
            city TEXT NOT NULL,
            state TEXT NOT NULL,
            status TEXT DEFAULT 'Pending',
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS certificates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            certificateId TEXT UNIQUE,
            applicationId TEXT,
            studentName TEXT,
            status TEXT DEFAULT 'Valid',
            issuedAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
});

// Home page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// Submit student application
app.post("/api/applications", (req, res) => {

    const { name, phone, gender, city, state } = req.body;

    if (!name || !phone || !gender || !city || !state) {
        return res.status(400).json({
            message: "All fields are required"
        });
    }

    const applicationId =
        "APP" + Date.now().toString().slice(-8);

    const sql = `
        INSERT INTO applications
        (applicationId, name, phone, gender, city, state)
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.run(
        sql,
        [applicationId, name, phone, gender, city, state],
        function(err) {

            if (err) {
                return res.status(500).json({
                    message: "Application submission failed"
                });
            }

            res.status(201).json({
                message: "Application submitted successfully",
                applicationId: applicationId,
                status: "Pending"
            });
        }
    );
});

// Track application
app.get("/api/applications/track/:applicationId", (req, res) => {

    const id = req.params.applicationId;

    db.get(
        "SELECT applicationId, name, status, createdAt FROM applications WHERE applicationId = ?",
        [id],
        (err, row) => {

            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (!row) {
                return res.status(404).json({
                    message: "Application not found"
                });
            }

            res.json(row);
        }
    );
});

// Verify certificate
app.get("/api/certificates/verify/:certificateId", (req, res) => {

    const id = req.params.certificateId;

    db.get(
        "SELECT * FROM certificates WHERE certificateId = ?",
        [id],
        (err, certificate) => {

            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (!certificate) {
                return res.status(404).json({
                    message: "Certificate not found"
                });
            }

            res.json({
                message: "Certificate verification successful",
                certificate: certificate
            });
        }
    );
});

// Admin: View all applications
app.get("/api/admin/applications", (req, res) => {

    db.all(
        "SELECT * FROM applications ORDER BY id DESC",
        [],
        (err, rows) => {

            if (err) {
                return res.status(500).json({
                    message: "Unable to fetch applications"
                });
            }

            res.json(rows);
        }
    );
});

// Admin: Approve application and issue certificate
app.post("/api/admin/applications/:applicationId/approve", (req, res) => {

    const id = req.params.applicationId;

    db.get(
        "SELECT * FROM applications WHERE applicationId = ?",
        [id],
        (err, application) => {

            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (!application) {
                return res.status(404).json({
                    message: "Application not found"
                });
            }

            if (application.status === "Approved") {
                return res.status(400).json({
                    message: "Application already approved"
                });
            }

            const certificateId =
                "CERT" + crypto.randomBytes(4).toString("hex").toUpperCase();

            db.serialize(() => {

                db.run(
                    "UPDATE applications SET status = 'Approved' WHERE applicationId = ?",
                    [id]
                );

                db.run(
                    `INSERT INTO certificates
                    (certificateId, applicationId, studentName)
                    VALUES (?, ?, ?)`,
                    [certificateId, id, application.name],
                    function(insertErr) {

                        if (insertErr) {
                            return res.status(500).json({
                                message: "Certificate issue failed"
                            });
                        }

                        res.json({
                            message: "Application approved successfully",
                            applicationId: id,
                            certificateId: certificateId
                        });
                    }
                );
            });
        }
    );
});

// Admin: Reject application
app.post("/api/admin/applications/:applicationId/reject", (req, res) => {

    const id = req.params.applicationId;

    db.run(
        "UPDATE applications SET status = 'Rejected' WHERE applicationId = ?",
        [id],
        function(err) {

            if (err) {
                return res.status(500).json({
                    message: "Database error"
                });
            }

            if (this.changes === 0) {
                return res.status(404).json({
                    message: "Application not found"
                });
            }

            res.json({
                message: "Application rejected successfully",
                applicationId: id,
                status: "Rejected"
            });
        }
    );
});

// Invalid route handler
app.use((req, res) => {
    res.status(404).json({
        message: "Route not found"
    });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
                                    
