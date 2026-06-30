const express = require('express');
const Imap = require('imap');
const { simpleParser } = require('mailparser');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ============================================================
// HOSTINGER EMAIL CONFIGURATION
// Environment variables se credentials lega (cloud deploy ke liye)
// Local testing ke liye default values hai
// ============================================================
const IMAP_CONFIG = {
    user: process.env.EMAIL_USER || 'hiring@goodmovelogistics.com',
    password: process.env.EMAIL_PASSWORD || 'Teamhiring@1616',
    host: process.env.EMAIL_HOST || 'imap.hostinger.com',
    port: parseInt(process.env.EMAIL_PORT) || 993,
    tls: true,
    tlsOptions: { rejectUnauthorized: false }
};

console.log('📧 Hostinger Email Server Configuration:');
console.log('   Email:', IMAP_CONFIG.user);
console.log('   Host:', IMAP_CONFIG.host);
console.log('   Port:', IMAP_CONFIG.port);
console.log('   Mode:', process.env.EMAIL_USER ? 'CLOUD (env vars)' : 'LOCAL (hardcoded)');

// ============================================================
// EMAIL FETCH FUNCTION
// ============================================================
function fetchEmails() {
    return new Promise((resolve, reject) => {
        const imap = new Imap(IMAP_CONFIG);
        const emails = [];

        imap.once('ready', function() {
            imap.openBox('INBOX', true, function(err) {
                if (err) {
                    console.log('❌ Error opening INBOX:', err.message);
                    imap.end();
                    return reject(err);
                }

                console.log('📥 Fetching emails from INBOX...');
                const f = imap.fetch('1:*', { bodies: '', struct: true });

                f.on('message', function(msg, seqno) {
                    msg.on('body', function(stream) {
                        simpleParser(stream, (err, parsed) => {
                            if (err) {
                                console.log('⚠️ Error parsing email:', err.message);
                                return;
                            }

                            emails.push({
                                from: parsed.from?.text || parsed.from?.value?.[0]?.address || 'Unknown',
                                to: parsed.to?.text || parsed.to?.value?.[0]?.address || '',
                                subject: parsed.subject || 'No Subject',
                                body: parsed.text || parsed.html || 'No content',
                                date: parsed.date?.toISOString() || new Date().toISOString(),
                                attachments: parsed.attachments?.map(a => a.filename).join(', ') || ''
                            });
                        });
                    });
                });

                f.once('end', function() {
                    console.log(`✅ Fetched ${emails.length} emails`);
                    imap.end();
                    resolve(emails);
                });

                f.once('error', function(err) {
                    console.log('❌ Fetch error:', err.message);
                    imap.end();
                    reject(err);
                });
            });
        });

        imap.once('error', function(err) {
            console.log('❌ IMAP Error:', err.message);
            reject(err);
        });

        imap.connect();
    });
}

// ============================================================
// API ROUTES
// ============================================================

// Fetch emails from Hostinger
app.post('/api/fetch-hostinger-emails', async (req, res) => {
    try {
        console.log('📥 Received request to fetch emails from Hostinger');
        
        const emails = await fetchEmails();
        
        console.log('✅ Returning', emails.length, 'emails to client');
        res.json({ success: true, emails });
    } catch(err) {
        console.log('❌ Error:', err.message);
        res.json({ 
            success: false, 
            message: err.message,
            hint: 'Make sure IMAP is enabled in Hostinger and credentials are correct'
        });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        service: 'Hostinger Email Server',
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// START SERVER
// ============================================================
app.listen(PORT, async () => {
    console.log(`\n🚀 Hostinger Email Server running on http://localhost:${PORT}`);
    console.log('📧 Testing IMAP connection...\n');
    
    try {
        await fetchEmails();
        console.log('\n✅ Server is ready!');
    } catch(err) {
        console.log('\n⚠️ Initial fetch failed:', err.message);
        console.log('   Server is still running. Check your credentials.\n');
    }
    
    console.log('📋 Available endpoints:');
    console.log(`   POST http://localhost:${PORT}/api/fetch-hostinger-emails`);
    console.log(`   GET  http://localhost:${PORT}/api/health`);
    console.log('\n💡 Keep this terminal open while using the app!');
    console.log('💡 Open app in browser → Inbox → "Fetch from Hostinger"\n');
});
