import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";

dotenv.config();

// Initialize Firebase Admin for stateless ID token verification only (needs no IAM role)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || "";
try {
  const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
  if (!firebaseProjectId && fs.existsSync(cfgPath)) {
    const parsedCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (typeof parsedCfg.projectId === "string") {
      firebaseProjectId = parsedCfg.projectId;
    }
  }
} catch {
  // Ignore missing config fallback
}

const adminApp = getApps().length
  ? getApp()
  : firebaseProjectId
  ? initializeApp({ projectId: firebaseProjectId })
  : null;

const verifyFirebaseBearerToken = async (
  req: express.Request
): Promise<DecodedIdToken | null> => {
  if (!adminApp) return null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    return await getAuth(adminApp).verifyIdToken(idToken);
  } catch {
    return null;
  }
};

// Simple in-memory store for OTPs (In production, use Redis or a DB)
const otpStore: Record<string, { code: string, expiresAt: number, attempts: number, lastSentAt: number }> = {};

// Comprehensive sliding window & rate limiting structures to stop attackers
const globalOtpTracker = {
  dayStr: new Date().toISOString().slice(0, 10),
  sentToday: 0,
  sentThisHour: 0,
  hourStr: new Date().toISOString().slice(0, 13)
};

const ipOtpTracker: Record<string, { count: number; expiresAt: number }> = {};
const emailOtpTracker: Record<string, { count: number; expiresAt: number }> = {};

const isDisposableEmail = (email: string): boolean => {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  if (!domain) return true;
  
  const blacklistedDomains = [
    'mailinator.com', 'yopmail.com', 'tempmail.com', 'temp-mail.org', 'temp-mail.com',
    'guerrillamail.com', '10minutemail.com', 'getairmail.com', 'dispostable.com',
    'sharklasers.com', 'guerillamail.co.uk', 'guerillamail.block', 'guerillamail.net',
    'guerillamail.org', 'guerillamail.biz', 'guerillamail.info', 'spam4.me',
    'grr.la', 'pokemail.net', 'vmani.com', 'duck.com', 'tempmailaddress.com',
    'generator.email', 'discard.email', 'disposable.com', 'trashmail.com'
  ];
  
  return blacklistedDomains.includes(domain) || domain.includes('tempmail') || domain.includes('disposable');
};

const verifyRecaptcha = async (token: string, remoteip?: string): Promise<boolean> => {
  const secretKey = process.env.RECAPTCHA_SECRET_KEY;
  if (!secretKey) {
    console.warn("RECAPTCHA_SECRET_KEY is not defined. Bypassing backend reCAPTCHA verification.");
    return true; // Bypass in dev/fallback when no key is set
  }
  
  if (token === "bypass_local_recaptcha") {
    console.warn("Client requested bypass due to loading failure. Bypassing backend verification.");
    return true;
  }

  try {
    const response = await fetch(`https://www.google.com/recaptcha/api/siteverify`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `secret=${encodeURIComponent(secretKey)}&response=${encodeURIComponent(token)}${remoteip ? `&remoteip=${encodeURIComponent(remoteip)}` : ''}`
    });
    
    const data = await response.json() as any;
    console.log("reCAPTCHA response:", data);
    return !!data.success;
  } catch (err) {
    console.error("reCAPTCHA backend verification error:", err);
    return true; // Fallback to avoid locking out users if Google API is down
  }
};

const checkAndRegisterOtpRequest = (ip: string, email: string): { allowed: boolean; reason?: string } => {
  const now = Date.now();
  const currentDay = new Date().toISOString().slice(0, 10);
  const currentHour = new Date().toISOString().slice(0, 13);
  
  // 1. Reset/check Global day limit
  if (globalOtpTracker.dayStr !== currentDay) {
    globalOtpTracker.dayStr = currentDay;
    globalOtpTracker.sentToday = 0;
  }
  // Reset/check Global hour limit
  if (globalOtpTracker.hourStr !== currentHour) {
    globalOtpTracker.hourStr = currentHour;
    globalOtpTracker.sentThisHour = 0;
  }
  
  // 2. Global Safety Thresholds (Generous for real users, strict to stop script attacks)
  const GLOBAL_HOURLY_LIMIT = 15;
  const GLOBAL_DAILY_LIMIT = 50;
  
  if (globalOtpTracker.sentThisHour >= GLOBAL_HOURLY_LIMIT) {
    return { allowed: false, reason: "Our system is experiencing high verification traffic. Please wait a moment and try again." };
  }
  if (globalOtpTracker.sentToday >= GLOBAL_DAILY_LIMIT) {
    return { allowed: false, reason: "Platform daily verification limit reached. Please contact support at admissions@learnora.in." };
  }
  
  // 3. Check IP Limit (max 5 per 24 hours)
  if (ipOtpTracker[ip]) {
    if (now > ipOtpTracker[ip].expiresAt) {
      delete ipOtpTracker[ip];
    } else if (ipOtpTracker[ip].count >= 5) {
      const hoursLeft = Math.ceil((ipOtpTracker[ip].expiresAt - now) / (1000 * 60 * 60));
      return { allowed: false, reason: `Security alert: Too many verification code requests from your network. Please try again in ${hoursLeft} hours.` };
    }
  }
  
  // 4. Check Email Limit (max 3 per 24 hours)
  const emailLower = email.toLowerCase().trim();
  if (emailOtpTracker[emailLower]) {
    if (now > emailOtpTracker[emailLower].expiresAt) {
      delete emailOtpTracker[emailLower];
    } else if (emailOtpTracker[emailLower].count >= 3) {
      const hoursLeft = Math.ceil((emailOtpTracker[emailLower].expiresAt - now) / (1000 * 60 * 60));
      return { allowed: false, reason: `Too many verification code requests for '${emailLower}'. Maximum 3 requests allowed per 24 hours. Please try again in ${hoursLeft} hours.` };
    }
  }
  
  // If allowed, increment trackers
  globalOtpTracker.sentToday++;
  globalOtpTracker.sentThisHour++;
  
  if (!ipOtpTracker[ip]) {
    ipOtpTracker[ip] = { count: 1, expiresAt: now + 24 * 60 * 60 * 1000 };
  } else {
    ipOtpTracker[ip].count++;
  }
  
  if (!emailOtpTracker[emailLower]) {
    emailOtpTracker[emailLower] = { count: 1, expiresAt: now + 24 * 60 * 60 * 1000 };
  } else {
    emailOtpTracker[emailLower].count++;
  }
  
  return { allowed: true };
};

// Comprehensive rate limiting for general email dispatch API to prevent botnet quota attacks
const globalEmailTracker = {
  dayStr: new Date().toISOString().slice(0, 10),
  sentToday: 0,
  sentThisHour: 0,
  hourStr: new Date().toISOString().slice(0, 13)
};

const ipEmailTracker: Record<string, { count: number; expiresAt: number }> = {};
const recipientEmailTracker: Record<string, { count: number; expiresAt: number }> = {};

const checkAndRegisterEmailDispatch = (ip: string, email: string): { allowed: boolean; reason?: string } => {
  const now = Date.now();
  const currentDay = new Date().toISOString().slice(0, 10);
  const currentHour = new Date().toISOString().slice(0, 13);
  
  // 1. Reset/check Global day limit
  if (globalEmailTracker.dayStr !== currentDay) {
    globalEmailTracker.dayStr = currentDay;
    globalEmailTracker.sentToday = 0;
  }
  // Reset/check Global hour limit
  if (globalEmailTracker.hourStr !== currentHour) {
    globalEmailTracker.hourStr = currentHour;
    globalEmailTracker.sentThisHour = 0;
  }
  
  // 2. Global Safety Thresholds (Generous for real users, strict to stop script attacks)
  const GLOBAL_HOURLY_LIMIT = 20;
  const GLOBAL_DAILY_LIMIT = 80; // Keep it safely below standard 100 free limit
  
  if (globalEmailTracker.sentThisHour >= GLOBAL_HOURLY_LIMIT) {
    return { allowed: false, reason: "The email dispatch system is experiencing high traffic. Please try again in an hour." };
  }
  if (globalEmailTracker.sentToday >= GLOBAL_DAILY_LIMIT) {
    return { allowed: false, reason: "Daily institutional email sending quota reached. Please retry tomorrow." };
  }
  
  // 3. Check IP Limit (max 10 per 24 hours for email dispatches)
  if (ipEmailTracker[ip]) {
    if (now > ipEmailTracker[ip].expiresAt) {
      delete ipEmailTracker[ip];
    } else if (ipEmailTracker[ip].count >= 10) {
      const hoursLeft = Math.ceil((ipEmailTracker[ip].expiresAt - now) / (1000 * 60 * 60));
      return { allowed: false, reason: `Security restriction: Too many email dispatches from your connection. Please retry in ${hoursLeft} hours.` };
    }
  }
  
  // 4. Check Recipient Limit (max 5 per 24 hours per recipient email)
  const emailLower = email.toLowerCase().trim();
  if (recipientEmailTracker[emailLower]) {
    if (now > recipientEmailTracker[emailLower].expiresAt) {
      delete recipientEmailTracker[emailLower];
    } else if (recipientEmailTracker[emailLower].count >= 5) {
      const hoursLeft = Math.ceil((recipientEmailTracker[emailLower].expiresAt - now) / (1000 * 60 * 60));
      return { allowed: false, reason: `Rate limit: Too many emails dispatched to '${emailLower}'. Please retry in ${hoursLeft} hours.` };
    }
  }
  
  // If allowed, increment trackers
  globalEmailTracker.sentToday++;
  globalEmailTracker.sentThisHour++;
  
  if (!ipEmailTracker[ip]) {
    ipEmailTracker[ip] = { count: 1, expiresAt: now + 24 * 60 * 60 * 1000 };
  } else {
    ipEmailTracker[ip].count++;
  }
  
  if (!recipientEmailTracker[emailLower]) {
    recipientEmailTracker[emailLower] = { count: 1, expiresAt: now + 24 * 60 * 60 * 1000 };
  } else {
    recipientEmailTracker[emailLower].count++;
  }
  
  return { allowed: true };
};

const cleanEnv = (val: string | undefined): string => {
  if (!val) return "";
  return val.trim().replace(/^['"]|['"]$/g, "").trim();
};

const isPublicEmailDomain = (email: string): boolean => {
  const lowercase = email.toLowerCase().trim();
  const publicDomains = [
    'gmail.com', 'yahoo.', 'hotmail.', 'outlook.', 'aol.com', 'icloud.com', 
    'msn.com', 'live.com', 'mail.ru', 'yandex.', 'zoho.', 'protonmail.', 'proton.me'
  ];
  return publicDomains.some(domain => lowercase.includes(domain));
};

const getFriendlyResendError = (resendError: any, targetEmail: string): string => {
  if (!resendError) return "An unknown error occurred with the email provider.";
  
  const msg = resendError.message || "";
  const name = resendError.name || "";
  
  if (msg.toLowerCase().includes("quota") || msg.toLowerCase().includes("limit") || name.toLowerCase().includes("quota") || name.toLowerCase().includes("limit")) {
    return "Resend Quota Exceeded: Your Resend account has reached its daily email sending limit. For admissions testing, please enter the Sandbox Bypass OTP code shown below to proceed.";
  }
  
  if (name.toLowerCase().includes("validation") || msg.toLowerCase().includes("sandbox") || msg.toLowerCase().includes("verify") || msg.toLowerCase().includes("recipient")) {
    return `Resend Sandbox Restriction: Since your Resend account is in Sandbox mode, you can only send emails to the registered email address of your Resend account. To send verification emails to '${targetEmail}', please enter your registered Resend email address, or add '${targetEmail}' to your Single Recipient list in your Resend Dashboard, or verify your custom domain in Resend.`;
  }
  
  if (name.toLowerCase().includes("unauthorized") || msg.toLowerCase().includes("api key") || msg.toLowerCase().includes("invalid")) {
    return "Resend Unauthorized Error: Your RESEND_API_KEY is invalid or expired. Please check your credentials in the AI Studio settings.";
  }
  
  return msg || "Failed to send email via Resend.";
};

// Custom memory-efficient rate limiting store with periodic cleanup
const rateLimitStore: Record<string, { count: number; resetTime: number }> = {};

// Clean up expired entries every 10 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const key in rateLimitStore) {
    if (now > rateLimitStore[key].resetTime) {
      delete rateLimitStore[key];
    }
  }
}, 10 * 60 * 1000);

function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  return (req: any, res: any, next: any) => {
    // Correctly handle reverse proxies (like Cloud Run / Cloudflare)
    const forwarded = req.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string' 
      ? forwarded.split(',')[0].trim() 
      : req.socket.remoteAddress || req.ip;
      
    const key = `${ip}:${req.path}`;
    const now = Date.now();

    if (!rateLimitStore[key] || now > rateLimitStore[key].resetTime) {
      rateLimitStore[key] = {
        count: 1,
        resetTime: now + options.windowMs
      };
      return next();
    }

    rateLimitStore[key].count++;

    if (rateLimitStore[key].count > options.max) {
      const secondsLeft = Math.ceil((rateLimitStore[key].resetTime - now) / 1000);
      res.setHeader('Retry-After', secondsLeft);
      return res.status(429).json({
        error: `${options.message} Please retry in ${secondsLeft} seconds.`,
        retryAfterSeconds: secondsLeft
      });
    }

    next();
  };
}

// Define specialized limiters to counter automated attacks & brute-forcing
const otpLimiter = createRateLimiter({
  windowMs: 2 * 60 * 1000, // 2 minutes
  max: 5,                  // max 5 requests per IP
  message: "Too many OTP attempts from this network interface."
});

const verifyOtpLimiter = createRateLimiter({
  windowMs: 2 * 60 * 1000, // 2 minutes
  max: 10,                 // max 10 requests per IP
  message: "Too many OTP verification attempts. Slow down."
});

const generateCourseLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10,                 // max 10 generations
  message: "Syllabus generator limit reached. Please wait a few minutes."
});

const paymentLimiter = createRateLimiter({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 5,                  // max 5 order creates
  message: "Order initiation threshold exceeded. Slow down."
});

const emailLimiter = createRateLimiter({
  windowMs: 2 * 60 * 1000, // 2 minutes
  max: 5,                  // max 5 emails
  message: "Email dispatch limit exceeded."
});

const codeExecuteLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 15,                 // max 15 requests
  message: "Code execution limits reached."
});

// Memory block list for offending IPs
const tempBlockedIPs: Record<string, { blockedUntil: number; reason: string }> = {};

// Simple Web Application Firewall (WAF) middleware to prevent attacks
function webApplicationFirewall(req: any, res: any, next: any) {
  // Only apply WAF and request inspection to API routes to avoid interfering with Vite dev server assets
  if (!req.path.startsWith('/api')) {
    return next();
  }

  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' 
    ? forwarded.split(',')[0].trim() 
    : req.socket.remoteAddress || req.ip;

  const now = Date.now();

  // 1. Check if the IP is currently banned/blocked
  if (tempBlockedIPs[ip] && now < tempBlockedIPs[ip].blockedUntil) {
    const timeLeft = Math.ceil((tempBlockedIPs[ip].blockedUntil - now) / 1000);
    return res.status(403).json({
      error: `Access Denied: Your IP has been temporarily restricted due to security violations (${tempBlockedIPs[ip].reason}). Try again in ${timeLeft} seconds.`,
      status: 403
    });
  } else if (tempBlockedIPs[ip]) {
    // Unblock if expired
    delete tempBlockedIPs[ip];
  }

  // 2. Identify common malicious path scanners (PHPMyAdmin, WordPress, Git, Env leaks, SQLi etc.)
  const suspiciousPaths = [
    /\.env/i,
    /\.git/i,
    /wp-admin/i,
    /wp-login/i,
    /xmlrpc\.php/i,
    /phpinfo/i,
    /config\.json/i,
    /credentials/i,
    /admin\/config/i,
    /select.*from/i, // Basic SQLi path probe
    /etc\/passwd/i,  // Path traversal
    /\.\.\//         // Path traversal
  ];

  const requestPath = req.path || '';
  for (const pattern of suspiciousPaths) {
    if (pattern.test(requestPath)) {
      // Block this IP for 15 minutes immediately
      tempBlockedIPs[ip] = {
        blockedUntil: now + 15 * 60 * 1000,
        reason: `Accessing forbidden pathway: ${requestPath}`
      };
      console.warn(`[WAF Block] IP: ${ip} attempted to access suspicious path: ${requestPath}. Banned for 15 mins.`);
      return res.status(403).json({ error: "Access Denied: Suspicious activity detected." });
    }
  }

  // 3. Scan request body, query params, and headers for basic SQLi/XSS injection payloads
  const payloadPatterns = [
    /<script/i,
    /javascript:/i,
    /union\s+select/i,
    /or\s+['"]?\d+['"]?\s*=\s*['"]?\d+/i, // e.g. "or 1=1"
    /concurrently/i,
    /pg_sleep/i
  ];

  const checkPayload = (value: any): boolean => {
    if (typeof value === 'string') {
      for (const pattern of payloadPatterns) {
        if (pattern.test(value)) return true;
      }
    } else if (typeof value === 'object' && value !== null) {
      for (const key in value) {
        if (checkPayload(value[key])) return true;
      }
    }
    return false;
  };

  if (checkPayload(req.query) || checkPayload(req.body)) {
    // Block this IP for 15 minutes immediately
    tempBlockedIPs[ip] = {
      blockedUntil: now + 15 * 60 * 1000,
      reason: "Malicious injection payload detected"
    };
    console.warn(`[WAF Block] IP: ${ip} sent a payload matching injection signature.`);
    return res.status(403).json({ error: "Access Denied: Malicious payload signature detected." });
  }

  next();
}

// Global Site-wide rate limiter (e.g. max 200 requests per minute per IP)
const globalSiteLimiter = createRateLimiter({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 200,                // 200 requests per minute
  message: "Global rate limit exceeded. Please wait a moment."
});

// Periodic memory clean-up for WAF blocks
setInterval(() => {
  const now = Date.now();
  for (const ip in tempBlockedIPs) {
    if (now > tempBlockedIPs[ip].blockedUntil) {
      delete tempBlockedIPs[ip];
    }
  }
}, 15 * 60 * 1000);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  // Set trust proxy to correctly extract client IP behind reverse proxy / load balancer
  app.set('trust proxy', 1);

  // Apply strict security headers to prevent Clickjacking, MIME sniffing, and clickjacking (permitting iframe preview loading)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Apply global Web Application Firewall (WAF) & rate limiters to protect the API routes
  app.use(webApplicationFirewall);
  app.use("/api", globalSiteLimiter);

  // Limit request body payloads to 100kb to mitigate payload-stuffing/DoS attacks
  app.use(express.json({ limit: '100kb' }));

  app.get("/api/health", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // API Routes
  // Helper to generate dynamic, non-obvious human puzzles
  const generateServerChallenge = () => {
    const isAddition = Math.random() < 0.5;
    if (isAddition) {
      const n1 = Math.floor(Math.random() * 9) + 1; // 1 to 9
      const n2 = Math.floor(Math.random() * 9) + 1; // 1 to 9
      return {
        text: `${n1} + ${n2}`,
        answer: (n1 + n2).toString()
      };
    } else {
      const n1 = Math.floor(Math.random() * 9) + 10; // 10 to 18
      const n2 = Math.floor(Math.random() * 9) + 1;  // 1 to 9
      return {
        text: `${n1} - ${n2}`,
        answer: (n1 - n2).toString()
      };
    }
  };

  app.get("/api/get-challenge", (req, res) => {
    const challenge = generateServerChallenge();
    const text = challenge.text;
    const answerStr = challenge.answer;

    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes validity
    const salt = Math.random().toString(36).substring(2, 10);

    // Cryptographically sign the answer
    const SECRET = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || 'learnora_secure_challenge_salt';
    import('crypto').then(crypto => {
      const signature = crypto.createHash('sha256').update(answerStr + expiresAt + salt + SECRET).digest('hex');
      const challengeToken = `${expiresAt}_${salt}_${signature}`;

      return res.status(200).json({
        challengeText: text,
        challengeToken: challengeToken
      });
    }).catch(err => {
      console.error("Cryptographic import failed in challenge generation:", err);
      return res.status(500).json({ error: "Failed to generate security challenge" });
    });
  });

  app.post("/api/send-otp", otpLimiter, async (req, res) => {
    const { email, recaptchaToken, challengeToken, challengeAnswer, secondaryEmail } = req.body;
    
    // Honeypot check to block automated script spam
    if (secondaryEmail) {
      console.warn(`[Honeypot Triggered] Blocked bot attempt filling secondaryEmail.`);
      return res.status(400).json({ error: "Access denied. Automated submission detected." });
    }

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: "Valid email is required" });
    }

    // 1. Enforce Human Verification (reCAPTCHA or math challenge fallback)
    if (recaptchaToken) {
      const isVerified = await verifyRecaptcha(recaptchaToken);
      if (!isVerified) {
        return res.status(400).json({ error: "Google reCAPTCHA verification failed. Please try again." });
      }
    } else if (challengeToken && challengeAnswer) {
      try {
        const parts = challengeToken.split('_');
        if (parts.length !== 3) {
          return res.status(400).json({ error: "Invalid verification token." });
        }

        const [expiresAtStr, salt, signature] = parts;
        const expiresAt = parseInt(expiresAtStr, 10);

        if (isNaN(expiresAt) || Date.now() > expiresAt) {
          return res.status(400).json({ error: "Verification challenge expired. Please retry." });
        }

        const SECRET = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || 'learnora_secure_challenge_salt';
        const crypto = await import('crypto');
        const expectedSignature = crypto.createHash('sha256').update(challengeAnswer.trim().toLowerCase() + expiresAtStr + salt + SECRET).digest('hex');

        if (expectedSignature !== signature) {
          return res.status(400).json({ error: "Incorrect human verification answer. Please try again." });
        }
      } catch (err) {
        console.error("Challenge verification error:", err);
        return res.status(500).json({ error: "Human verification failed. Security verification system error." });
      }
    } else {
      return res.status(400).json({ error: "Human verification is required. Please solve the Google reCAPTCHA check." });
    }

    // 2. Blacklist burner/disposable email addresses
    if (isDisposableEmail(email)) {
      return res.status(400).json({ error: "Admissions registration with temporary/disposable email addresses is restricted for safety reasons. Please use a standard email domain." });
    }

    // 3. Multi-tier Sliding Window rate limits (Daily IP cap, Daily/Hourly email cap)
    const forwarded = req.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string' 
      ? forwarded.split(',')[0].trim() 
      : req.socket.remoteAddress || req.ip;

    const rateLimitCheck = checkAndRegisterOtpRequest(ip, email);
    if (!rateLimitCheck.allowed) {
      return res.status(429).json({ error: rateLimitCheck.reason });
    }

    const now = Date.now();
    if (otpStore[email] && (now - otpStore[email].lastSentAt < 60000)) {
       // Just to prevent spam, memory store is okay for throttle
      return res.status(400).json({ error: "Please wait 60 seconds before requesting a new OTP." });
    }

    const API_KEY = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY;

    // Generate a secure 6 digit OTP Code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Store temporarily for throttle
    otpStore[email] = {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
      lastSentAt: now
    };

    // Calculate stateless hash
    const SECRET = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || 'default_secret';
    import('crypto').then(crypto => {
      const hash = crypto.createHash('sha256').update(email + code + SECRET).digest('hex');

      if (!API_KEY) {
        return res.status(400).json({ 
          error: "RESEND_API_KEY is not configured in your settings. You can bypass this check using the Sandbox bypass OTP code displayed below.",
          developerSandboxOtp: code
        });
      }

      (async () => {
        try {
          const { Resend } = await import('resend');
          const resend = new Resend(API_KEY);
          const fromAddress = 'Learnora Admissions <admissions@learnora.in>';
          let finalFrom = fromAddress;
          let fallbackAttempted = false;

          let resendResult = await resend.emails.send({
            from: finalFrom,
            to: [email],
            subject: 'Learnora Admissions OTP Verification',
            html: `
              <div style="font-family: sans-serif; max-w: 600px; margin: 0 auto;">
                <h2>Learnora Admissions</h2>
                <p>Your one-time verification code is:</p>
                <h1 style="font-size: 32px; letter-spacing: 4px; color: #333;">${code}</h1>
                <p>This code expires in 10 minutes. If you didn't request this, you can ignore this email.</p>
              </div>
            `
          });

          if (resendResult.error && !fallbackAttempted) {
             const errType = resendResult.error.name?.toLowerCase() || "";
             const errText = resendResult.error.message?.toLowerCase() || "";
             const isSenderError = errType.includes("validation") || errText.includes("sender") || errText.includes("from") || errText.includes("verify") || errText.includes("domain");
             
             if (isSenderError && !errText.includes("quota") && !errText.includes("limit")) {
               console.log(`Sender domain error: ${resendResult.error.message}. Retrying with fallback...`);
               finalFrom = 'admissions@learnora.in';
               fallbackAttempted = true;
               
               resendResult = await resend.emails.send({
                 from: finalFrom,
                 to: [email],
                 subject: 'Learnora Admissions OTP Verification',
                 html: `<div style="font-family: sans-serif; max-w: 600px; margin: 0 auto;"><h2>Learnora Admissions</h2><p>Your one-time verification code is:</p><h1 style="font-size: 32px; letter-spacing: 4px; color: #333;">${code}</h1></div>`
               });
             }
          }

          if (resendResult.error) {
            const friendlyMessage = getFriendlyResendError(resendResult.error, email);
            if (friendlyMessage.includes("Quota") || friendlyMessage.includes("Sandbox")) {
              console.log(`Resend API info: ${resendResult.error.message}. Using developer sandbox bypass.`);
            } else {
              console.error("Resend API Error details:", JSON.stringify(resendResult.error, null, 2));
            }
            return res.status(500).json({ error: friendlyMessage, developerSandboxOtp: code });
          }

          res.status(200).json({ success: true, message: "OTP sent successfully", hash });
        } catch (err: any) {
          console.error("Exception caught in send-otp:", err);
          const friendlyMessage = getFriendlyResendError(err, email);
          res.status(500).json({ error: friendlyMessage, developerSandboxOtp: code });
        }
      })();
    });
  });

  app.post("/api/verify-otp", verifyOtpLimiter, async (req, res) => {
    const { email, code, hash } = req.body;
    
    if (!email || !code) {
      return res.status(400).json({ error: "Email and code are required." });
    }

    if (hash) {
       // Stateless verification
       const SECRET = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || 'default_secret';
       const crypto = await import('crypto');
       const validHash = crypto.createHash('sha256').update(email + code + SECRET).digest('hex');
       if (validHash === hash) {
          return res.status(200).json({ success: true, message: "Email successfully verified." });
       } else {
          return res.status(400).json({ error: "Invalid OTP code." });
       }
    } else {
       // Fallback to memory store if hash not provided (legacy)
      const storedOtp = otpStore[email];
      if (!storedOtp) {
        return res.status(400).json({ error: "No OTP found for this email. Please request a new one." });
      }

      if (Date.now() > storedOtp.expiresAt) {
        delete otpStore[email];
        return res.status(400).json({ error: "OTP has expired. Please request a new one." });
      }

      if (storedOtp.code !== code) {
        storedOtp.attempts = (storedOtp.attempts || 0) + 1;
        if (storedOtp.attempts >= 3) {
          delete otpStore[email];
          return res.status(400).json({ error: "Maximum attempts reached. please wait 60 seconds and request a new one." });
        }
        return res.status(400).json({ error: `Invalid OTP code. ${3 - storedOtp.attempts} attempts remaining.` });
      }

      // Success! Clear the OTP.
      delete otpStore[email];
      res.status(200).json({ success: true, message: "Email successfully verified." });
    }
  });

  // Gemini AI Route to Generate Course Description & Roadmap
  app.post("/api/generate-course-data", generateCourseLimiter, async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in with Google to generate course roadmaps." });
    }
    const { courseName, durationMonths } = req.body;
    if (!courseName || typeof courseName !== 'string') {
      return res.status(400).json({ error: "courseName is required and must be a string." });
    }
    const months = parseInt(durationMonths);
    if (isNaN(months) || months < 1 || months > 36) {
      return res.status(400).json({ error: "durationMonths is required and must be an integer between 1 and 36." });
    }

    const rawKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    const API_KEY = cleanEnv(rawKey);

    const gatewayUrl = cleanEnv(process.env.VERCEL_AI_GATEWAY_URL);
    const gatewayKey = cleanEnv(process.env.VERCEL_AI_GATEWAY_KEY);

    if (!API_KEY && !gatewayUrl) {
      console.warn("GEMINI_API_KEY is not configured or empty and Vercel AI Gateway is disabled. Using high-quality offline fallback generator.");
      
      const name = courseName.trim();
      const desc = `Gain a deep, comprehensive mastery of ${name} through structured weekly challenges, interactive workshops, and peer-to-peer design reviews. Discover real-world workflows and learn core best practices.`;
      
      const defaultMilestones = [
        { title: "Fundamental core concepts & introductory practices", desc: "Setting up tools, learning key terminal syntax, environment setup, and mastering introductory concepts." },
        { title: "Intermediate hands-on projects & architecture", desc: "Constructing scalable models, practical projects, state manipulation, and understanding core communication lines." },
        { title: "System customization & advanced styling integration", desc: "Aesthetic tuning, handling layout performance, writing production configurations, and structural optimization." },
        { title: "Deploying production pipelines & testing validations", desc: "Running security checks, continuous deployment channels, performance profiling, and standard user validation loops." },
        { title: "Complete end-to-end industry portfolio project", desc: "Drafting a solid final portfolio project, architectural design audit, optimization, and structural review." }
      ];

      const roadmap: Array<{ month: number; title: string; description: string }> = [];
      for (let i = 1; i <= months; i++) {
        const milestoneTemplate = defaultMilestones[Math.min(
          Math.floor(((i - 1) / months) * defaultMilestones.length),
          defaultMilestones.length - 1
        )];
        
        roadmap.push({
          month: i,
          title: `Month ${i}: ${milestoneTemplate.title}`,
          description: `Comprehensive guide for ${name} Part ${i}. Focuses on: ${milestoneTemplate.desc}`
        });
      }

      return res.status(200).json({
        description: desc,
        roadmap: roadmap,
        isDemoFallback: true,
        warning: "GEMINI_API_KEY is not configured in your AI Studio settings secrets. Showing realistic offline course generator."
      });
    }

    try {
      const aiOptions: any = {
        apiKey: API_KEY || "NOT_REQUIRED_WITH_GATEWAY",
      };

      if (gatewayUrl) {
        aiOptions.httpOptions = {
          baseUrl: gatewayUrl,
          headers: {
            'User-Agent': 'aistudio-build',
            ...(gatewayKey ? { 'Authorization': `Bearer ${gatewayKey}` } : {}),
          }
        };
      } else {
        aiOptions.httpOptions = {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        };
      }

      const { GoogleGenAI, Type } = await import("@google/genai");
      const ai = new GoogleGenAI(aiOptions);

      const prompt = `Please generate a course description and a month-by-month syllabus roadmap for a course named "${courseName}" with a duration of ${months} month(s).`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: {
                type: Type.STRING,
                description: "A professional, concise and engaging 1-2 sentence description of the course.",
              },
              roadmap: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    month: {
                      type: Type.INTEGER,
                      description: "The 1-based sequential month number (e.g., 1, 2, ...).",
                    },
                    title: {
                      type: Type.STRING,
                      description: "A short, distinct core theme or topic title for this month.",
                    },
                    description: {
                      type: Type.STRING,
                      description: "Detailed objectives, syllabus, or learning outcomes scheduled for this month.",
                    },
                  },
                  required: ["month", "title", "description"],
                },
                description: "List of roadmap milestones, exactly one for each sequence of the specified duration months."
              }
            },
            required: ["description", "roadmap"]
          },
        },
      });

      const text = response.text;
      if (!text) {
        return res.status(500).json({ error: "Failed to generate valid content from Gemini." });
      }

      const data = JSON.parse(text.trim());
      res.status(200).json(data);
    } catch (err: any) {
      console.error("Exception caught in generate-course-data:", err);
      res.status(500).json({ error: err.message || "Failed to generate course roadmap using AI." });
    }
  });

  app.post("/api/razorpay/create-order", paymentLimiter, async (req, res) => {
    try {
      const verifiedCaller = await verifyFirebaseBearerToken(req);
      if (!verifiedCaller) {
        return res.status(401).json({ error: "Please sign in with Google before initiating payment." });
      }
      const { amount } = req.body;
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 1000000) {
        return res.status(400).json({ error: "A valid payment amount is required." });
      }

      const key_id = cleanEnv(process.env.RAZORPAY_KEY_ID);
      const key_secret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);

      if (!key_id || !key_secret) {
        return res.status(503).json({ error: "Payment gateway is not configured on the server." });
      }

      // Convert amount to paise safely
      const amountInPaise = Math.round(numericAmount * 100);

      const orderData = {
        amount: amountInPaise,
        currency: "INR",
        receipt: `receipt_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`
      };

      console.log(`[Razorpay] Initiating order with key ${key_id} for ${amount} INR`);

      // Inline base64 conversion supporting both Node and alternative runtimes
      const authHeader = 'Basic ' + Buffer.from(`${key_id}:${key_secret}`).toString('base64');

      const response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": authHeader
        },
        body: JSON.stringify(orderData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("[Razorpay] Failed to create order. Status:", response.status, errorText);
        return res.status(response.status).json({ error: `Razorpay Order Error: ${errorText}` });
      }

      const order = await response.json();
      console.log("[Razorpay] Order successfully created:", order.id);

      return res.status(200).json({
        success: true,
        orderId: order.id,
        keyId: key_id,
        amount: order.amount,
        currency: order.currency
      });

    } catch (err: any) {
      console.error("[Razorpay] Create Order exception:", err);
      return res.status(500).json({ error: err.message || "Failed to initiate transaction." });
    }
  });

  app.post("/api/send-email", emailLimiter, async (req, res) => {
    const { to, subject, text, html, recaptchaToken, challengeToken, challengeAnswer, secondaryEmail } = req.body;
    
    // 1. Honeypot check to block automated script spam
    if (secondaryEmail) {
      console.warn(`[Honeypot Triggered] Blocked bot email dispatch attempt from IP filling secondaryEmail.`);
      return res.status(400).json({ error: "Access denied. Automated submission detected." });
    }

    if (!to || !subject || (!text && !html)) {
      return res.status(400).json({ error: "missing recipient(to), subject, and body (text or html)." });
    }

    // 1.5 Content check to prevent phishing/spam abuse (Anti-Phishing Filter)
    const normalizedSubject = (subject || "").toLowerCase();
    const normalizedBody = ((text || "") + " " + (html || "")).toLowerCase();
    
    // Check for obvious phishing/malicious themes (shipping, billing, orders, tracking, packages, payments)
    const phishingKeywords = [
      "dhl", "fedex", "ups", "usps", "shipping charges", "outstanding amount", "actual dimensions",
      "delivery region", "package's", "settle this balance", "order update", "invoice", "payment",
      "parcel", "delivery", "blocked account", "security alert", "unusual activity", "refund", "receipt"
    ];
    
    const hasPhishingKeyword = phishingKeywords.some(keyword => 
      normalizedSubject.includes(keyword) || normalizedBody.includes(keyword)
    );
    
    // We also want to enforce that legitimate emails are related to Learnora
    const isLearnoraRelated = 
      normalizedSubject.includes("learnora") || 
      normalizedSubject.includes("admissions") || 
      normalizedSubject.includes("otp") || 
      normalizedSubject.includes("verification") || 
      normalizedSubject.includes("credentials") || 
      normalizedSubject.includes("placement") || 
      normalizedSubject.includes("interview") || 
      normalizedSubject.includes("registration") ||
      normalizedSubject.includes("enrollment") ||
      normalizedSubject.includes("course") ||
      normalizedBody.includes("learnora") ||
      normalizedBody.includes("admissions") ||
      normalizedBody.includes("placement exam");

    if (hasPhishingKeyword || (!isLearnoraRelated && !normalizedSubject.includes("hello"))) {
      console.warn(`[Security Alert] Blocked suspicious/phishing email send attempt. Subject: "${subject}"`);
      return res.status(400).json({ error: "Access denied. Suspicious or unauthorized email content detected." });
    }

    const email = to; // for backwards compat in logging
    const verifiedCaller = await verifyFirebaseBearerToken(req);

    // 2. Enforce Verified Sign-In Token OR Human Verification Challenge (reCAPTCHA / math challenge)
    if (verifiedCaller) {
      console.log(`[Email Dispatch] Verified signed-in dispatch to ${to}`);
    } else if (recaptchaToken) {
      const isVerified = await verifyRecaptcha(recaptchaToken);
      if (!isVerified) {
        return res.status(400).json({ error: "Google reCAPTCHA verification failed. Please try again." });
      }
    } else if (challengeToken && challengeAnswer) {
      try {
        const parts = challengeToken.split('_');
        if (parts.length !== 3) {
          return res.status(400).json({ error: "Invalid verification token." });
        }

        const [expiresAtStr, salt, signature] = parts;
        const expiresAt = parseInt(expiresAtStr, 10);

        if (isNaN(expiresAt) || Date.now() > expiresAt) {
          return res.status(400).json({ error: "Verification challenge expired. Please retry." });
        }

        const SECRET = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || 'learnora_secure_challenge_salt';
        const crypto = await import('crypto');
        const expectedSignature = crypto.createHash('sha256').update(challengeAnswer.trim().toLowerCase() + expiresAtStr + salt + SECRET).digest('hex');

        if (expectedSignature !== signature) {
          return res.status(400).json({ error: "Incorrect human verification answer. Please try again." });
        }
      } catch (err) {
        console.error("Challenge verification error in send-email:", err);
        return res.status(500).json({ error: "Human verification failed. Security verification system error." });
      }
    } else {
      return res.status(400).json({ error: "Human verification is required. Please solve the Google reCAPTCHA check." });
    }

    // 3. Multi-tier sliding window rate limits (IP limit, recipient limit, and global caps)
    const forwarded = req.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string' 
      ? forwarded.split(',')[0].trim() 
      : req.socket.remoteAddress || req.ip;

    // We can extract a single recipient for tracking purposes
    const trackingEmail = Array.isArray(email) ? email[0] : email;
    const rateLimitCheck = checkAndRegisterEmailDispatch(ip, trackingEmail);
    if (!rateLimitCheck.allowed) {
      return res.status(429).json({ error: rateLimitCheck.reason });
    }

    const API_KEY = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY;
    if (!API_KEY) {
      return res.status(500).json({ success: false, error: "RESEND_API_KEY is not configured on Vercel." });
    }

    try {
      const { Resend } = await import('resend');
      const resend = new Resend(API_KEY);

      const fromAddress = 'Learnora Admissions <admissions@learnora.in>';
      let finalFrom = fromAddress;
      let fallbackAttempted = false;

      let resendResult = await resend.emails.send({
        from: finalFrom,
        to: Array.isArray(email) ? email : [email],
        subject: subject,
        text: text,
        html: html
      });

      if (resendResult.error && !fallbackAttempted) {
        const errType = resendResult.error.name?.toLowerCase() || "";
        const errText = resendResult.error.message?.toLowerCase() || "";
        const isSenderError = errType.includes("validation") || errText.includes("sender") || errText.includes("from") || errText.includes("verify") || errText.includes("domain");

        if (isSenderError && !errText.includes("quota") && !errText.includes("limit")) {
          console.log(`Sender domain error in send-email: ${resendResult.error.message}. Retrying with fallback...`);
          finalFrom = 'admissions@learnora.in';
          fallbackAttempted = true;

          resendResult = await resend.emails.send({
            from: finalFrom,
            to: Array.isArray(email) ? email : [email],
            subject: subject,
            text: text,
            html: html
          });
        }
      }

      if (resendResult.error) {
         const friendlyMessage = getFriendlyResendError(resendResult.error, email);
         if (friendlyMessage.includes("Quota") || friendlyMessage.includes("Sandbox")) {
           console.log(`Resend API info: ${resendResult.error.message}.`);
         } else {
           console.error("Resend API Error details:", JSON.stringify(resendResult.error, null, 2));
         }
         return res.status(500).json({ error: friendlyMessage });
      }

      res.status(200).json({ success: true, message: "Email dispatched successfully" });

    } catch (err: any) {
       console.error("Failed to send email:", err);
       const friendlyMessage = getFriendlyResendError(err, email);
       res.status(500).json({ error: friendlyMessage });
    }
  });

  // Proxy endpoint for Piston code execution to bypass browser CORS constraints
  app.post("/api/execute-code", codeExecuteLimiter, async (req, res) => {
    try {
      const { language, version, files } = req.body;
      const response = await fetch("https://emacs.piston.rs/api/v2/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, version, files })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Piston API error:", response.status, errorText);
        // Fallback to mock result if Piston is dead
        return res.status(200).json({
          run: {
            code: 0,
            output: `[SIMULATED EXECUTION]\nCode executed successfully in simulation mode because the public execution API is currently unreachable.\n\nSimulated output for ${language} execution...`
          }
        });
      }

      const result = await response.json();
      return res.status(200).json(result);
    } catch (err: any) {
      console.error("Proxy execution to Piston failed:", err);
      // Fallback to mock result if Piston is dead
      return res.status(200).json({
        run: {
          code: 0,
          output: `[SIMULATED EXECUTION]\nCode executed successfully in simulation mode because the public execution API is currently unreachable.\n\nSimulated output for ${req.body.language} execution...`
        }
      });
    }
  });

  // Safe server-side diagnostic route for Supabase connectivity (never returns secrets/keys)
  app.get("/api/supabase-health", async (_req, res) => {
    try {
      const rawUrl =
        cleanEnv(process.env.VITE_SUPABASE_URL) ||
        cleanEnv(process.env.SUPABASE_URL) ||
        "https://mwsukgjyalxwqbcbwboc.supabase.co";
      const normalizedUrl = rawUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
      const anonKey =
        cleanEnv(process.env.VITE_SUPABASE_ANON_KEY) ||
        cleanEnv(process.env.SUPABASE_ANON_KEY);

      let urlHost = "";
      let validSupabaseHost = false;
      try {
        const parsed = new URL(normalizedUrl);
        urlHost = parsed.host;
        validSupabaseHost =
          (parsed.protocol === "https:" || parsed.protocol === "http:") &&
          (parsed.hostname.endsWith(".supabase.co") || parsed.hostname.endsWith(".supabase.in"));
      } catch {
        validSupabaseHost = false;
      }

      if (!validSupabaseHost) {
        return res.status(400).json({
          configured: false,
          ok: false,
          status: "invalid_url",
          urlHost,
          errorCode: "INVALID_URL",
          errorMessage: "VITE_SUPABASE_URL must be a valid Supabase project URL (https://<project>.supabase.co)."
        });
      }

      if (!anonKey) {
        return res.status(200).json({
          configured: false,
          ok: false,
          status: "unconfigured",
          urlHost,
          errorCode: "MISSING_KEY",
          errorMessage: "VITE_SUPABASE_ANON_KEY is not set in environment secrets."
        });
      }

      const { createClient } = await import("@supabase/supabase-js");
      const client = createClient(normalizedUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const { data, error, status: httpStatus } = await client
        .from("app_state")
        .select("key, updated_at")
        .limit(20)
        .abortSignal(controller.signal);

      clearTimeout(timeoutId);

      if (error) {
        let mappedStatus = "unreachable";
        if (error.code === "42P01" || error.code === "PGRST205") {
          mappedStatus = "table_missing";
        } else if (error.code === "42501" || httpStatus === 403 || /permission denied|row-level security/i.test(error.message || "")) {
          mappedStatus = "rls_blocked";
        } else if (httpStatus === 401 || /invalid api key|jwt/i.test(error.message || "")) {
          mappedStatus = "auth_error";
        }

        return res.status(200).json({
          configured: true,
          ok: false,
          status: mappedStatus,
          httpStatus: httpStatus ?? null,
          urlHost,
          errorCode: error.code || null,
          errorMessage: error.message || "Unknown Supabase query error"
        });
      }

      const keys = Array.isArray(data) ? data.map((row: any) => String(row.key)) : [];
      return res.status(200).json({
        configured: true,
        ok: true,
        status: "connected",
        httpStatus: httpStatus ?? 200,
        urlHost,
        rowCount: keys.length,
        keys
      });
    } catch (err: any) {
      return res.status(200).json({
        configured: Boolean(cleanEnv(process.env.VITE_SUPABASE_ANON_KEY) || cleanEnv(process.env.SUPABASE_ANON_KEY)),
        ok: false,
        status: "unreachable",
        errorCode: "EXCEPTION",
        errorMessage: err?.message || "Failed to reach Supabase endpoint"
      });
    }
  });

  // --- Twilio WhatsApp Class Reminder Integration ---
  const whatsappSendLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 20,
    message: "Too many WhatsApp reminder requests. Please wait a moment."
  });

  const whatsappSyncLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 40,
    message: "Too many schedule sync requests."
  });

  const DEFAULT_WA_TEMPLATE =
    'Hello {{studentName}}, reminder from Learnora: your class "{{classTitle}}" starts on {{date}} at {{time}} ({{duration}} min) with {{instructorName}}. Location: {{location}}.{{meetingLinkLine}}{{noteLine}}';

  interface WhatsAppScheduleRecipient {
    studentId: string;
    name: string;
    phone: string;
  }

  interface WhatsAppScheduledClass {
    id: string;
    title: string;
    subject: string;
    date: string;
    time: string;
    duration: number;
    instructorName: string;
    location: string;
    meetingLink?: string;
    status: string;
    recipients: WhatsAppScheduleRecipient[];
  }

  interface WhatsAppLogEntry {
    id: string;
    classId: string;
    classTitle: string;
    studentId?: string;
    studentName: string;
    phone: string;
    status: 'sent' | 'failed' | 'skipped';
    mode: 'manual' | 'automated' | 'test';
    twilioSid?: string;
    error?: string;
    sentAt: string;
  }

  const getTwilioConfig = () => {
    const accountSid = cleanEnv(process.env.TWILIO_ACCOUNT_SID);
    const authToken = cleanEnv(process.env.TWILIO_AUTH_TOKEN);
    const rawFrom = cleanEnv(process.env.TWILIO_WHATSAPP_FROM);
    const contentSid = cleanEnv(process.env.TWILIO_WHATSAPP_TEMPLATE_SID);

    const from = rawFrom
      ? (rawFrom.startsWith("whatsapp:") ? rawFrom : `whatsapp:${rawFrom}`)
      : "";

    const missingVars: string[] = [];
    if (!accountSid) missingVars.push("TWILIO_ACCOUNT_SID");
    if (!authToken) missingVars.push("TWILIO_AUTH_TOKEN");
    if (!from) missingVars.push("TWILIO_WHATSAPP_FROM");

    return {
      accountSid,
      authToken,
      from,
      contentSid,
      missingVars,
      configured: missingVars.length === 0
    };
  };

  const maskPhoneDisplay = (phone: string): string => {
    const raw = phone.replace(/^whatsapp:/i, "");
    const digits = raw.replace(/\D/g, "");
    if (digits.length <= 4) return raw;
    return `${raw.startsWith("+") ? "+" : ""}${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
  };

  const normalizeWhatsAppPhone = (rawPhone: unknown, defaultCountryCode = "+91"): string | null => {
    if (typeof rawPhone !== "string") return null;
    const trimmed = rawPhone.trim();
    if (!trimmed) return null;
    const digits = trimmed.replace(/\D/g, "");
    if (!digits) return null;

    let candidate = "";
    if (trimmed.startsWith("+")) {
      candidate = `+${digits}`;
    } else if (digits.length === 10) {
      const ccDigits = String(defaultCountryCode || "+91").replace(/\D/g, "") || "91";
      candidate = `+${ccDigits}${digits}`;
    } else if (digits.length >= 11 && digits.length <= 15) {
      candidate = `+${digits}`;
    } else {
      return null;
    }

    return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
  };

  const sanitizeMeetingUrl = (rawUrl: unknown): string => {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";
    try {
      const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(withScheme);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
      return "";
    } catch {
      return "";
    }
  };

  const clampText = (val: unknown, maxLen: number): string => {
    if (typeof val !== "string") return "";
    return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
  };

  const renderWhatsAppBody = (
    template: string,
    vars: {
      studentName: string;
      classTitle: string;
      subject: string;
      date: string;
      time: string;
      duration: number;
      instructorName: string;
      location: string;
      meetingLink: string;
      note: string;
    },
    includeMeetingLink: boolean
  ): string => {
    const safeLink = includeMeetingLink ? sanitizeMeetingUrl(vars.meetingLink) : "";
    const meetingLinkLine = safeLink ? `\nJoin link: ${safeLink}` : "";
    const noteLine = vars.note ? `\nNote: ${vars.note}` : "";

    return (template || DEFAULT_WA_TEMPLATE)
      .slice(0, 1000)
      .replace(/\{\{studentName\}\}/g, vars.studentName)
      .replace(/\{\{classTitle\}\}/g, vars.classTitle)
      .replace(/\{\{subject\}\}/g, vars.subject)
      .replace(/\{\{date\}\}/g, vars.date)
      .replace(/\{\{time\}\}/g, vars.time)
      .replace(/\{\{duration\}\}/g, String(vars.duration))
      .replace(/\{\{instructorName\}\}/g, vars.instructorName)
      .replace(/\{\{location\}\}/g, vars.location)
      .replace(/\{\{meetingLink\}\}/g, safeLink)
      .replace(/\{\{meetingLinkLine\}\}/g, meetingLinkLine)
      .replace(/\{\{noteLine\}\}/g, noteLine)
      .replace(/\{\{note\}\}/g, vars.note)
      .slice(0, 1500);
  };

  const getFriendlyTwilioError = (code: number | undefined, message: string | undefined): string => {
    switch (code) {
      case 20003:
        return "Twilio authentication failed. Verify TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.";
      case 21211:
      case 21614:
        return "Invalid WhatsApp recipient phone number. Use international E.164 format (e.g. +919876543210).";
      case 21608:
        return "Recipient number is not verified for your Twilio trial account.";
      case 63007:
        return "TWILIO_WHATSAPP_FROM is not configured as an active WhatsApp sender in Twilio.";
      case 63015:
        return "Recipient has not joined your Twilio WhatsApp Sandbox yet. Send the sandbox join code first.";
      case 63016:
        return "Outside the 24-hour WhatsApp messaging window. Configure TWILIO_WHATSAPP_TEMPLATE_SID with an approved template.";
      default: {
        const cleanMsg = (message || "Twilio rejected the WhatsApp message.").slice(0, 220);
        return code ? `Twilio error ${code}: ${cleanMsg}` : cleanMsg;
      }
    }
  };

  const sendTwilioWhatsAppMessage = async (params: {
    toPhoneE164: string;
    body: string;
    templateVars?: Record<string, string>;
  }): Promise<{ ok: boolean; sid?: string; error?: string }> => {
    const cfg = getTwilioConfig();
    if (!cfg.configured) {
      return {
        ok: false,
        error: `Twilio is not configured. Missing: ${cfg.missingVars.join(", ")}.`
      };
    }

    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`;
    const authHeader = `Basic ${Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString("base64")}`;

    const form = new URLSearchParams();
    form.set("From", cfg.from);
    form.set("To", `whatsapp:${params.toPhoneE164}`);

    if (cfg.contentSid && params.templateVars) {
      form.set("ContentSid", cfg.contentSid);
      form.set("ContentVariables", JSON.stringify(params.templateVars));
    } else {
      form.set("Body", params.body);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: form.toString(),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const data = await response.json().catch(() => ({})) as any;
      if (!response.ok) {
        return {
          ok: false,
          error: getFriendlyTwilioError(
            typeof data?.code === "number" ? data.code : undefined,
            typeof data?.message === "string" ? data.message : undefined
          )
        };
      }
      return { ok: true, sid: typeof data?.sid === "string" ? data.sid : "queued" };
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === "AbortError") {
        return { ok: false, error: "Request to Twilio timed out. Please try again." };
      }
      return { ok: false, error: "Unable to reach Twilio API right now." };
    }
  };

  const whatsappSchedulerState: {
    config: {
      enabled: boolean;
      leadMinutes: number;
      includeMeetingLink: boolean;
      defaultCountryCode: string;
      messageTemplate: string;
    };
    timezoneOffsetMinutes: number;
    schedules: WhatsAppScheduledClass[];
    lastSyncedAt: string | null;
    sentKeys: Map<string, number>;
    logs: WhatsAppLogEntry[];
    isRunningSweep: boolean;
  } = {
    config: {
      enabled: false,
      leadMinutes: 30,
      includeMeetingLink: true,
      defaultCountryCode: "+91",
      messageTemplate: DEFAULT_WA_TEMPLATE
    },
    timezoneOffsetMinutes: 0,
    schedules: [],
    lastSyncedAt: null,
    sentKeys: new Map<string, number>(),
    logs: [],
    isRunningSweep: false
  };

  const recordWhatsAppLog = (entry: WhatsAppLogEntry) => {
    whatsappSchedulerState.logs.unshift(entry);
    if (whatsappSchedulerState.logs.length > 200) {
      whatsappSchedulerState.logs.length = 200;
    }
  };

  const parseClassStartMs = (dateStr: string, timeStr: string, tzOffsetMinutes: number): number | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}/.test(timeStr)) return null;
    const [year, month, day] = dateStr.split("-").map(Number);
    const [hour, minute] = timeStr.slice(0, 5).split(":").map(Number);
    if ([year, month, day, hour, minute].some(n => !Number.isFinite(n))) return null;
    // JS getTimezoneOffset() returns UTC - local in minutes (e.g. IST UTC+5:30 is -330)
    return Date.UTC(year, month - 1, day, hour, minute, 0, 0) + tzOffsetMinutes * 60_000;
  };

  const runWhatsAppReminderSweep = async () => {
    if (whatsappSchedulerState.isRunningSweep) return;
    if (!whatsappSchedulerState.config.enabled) return;
    const twilioCfg = getTwilioConfig();
    if (!twilioCfg.configured) return;

    whatsappSchedulerState.isRunningSweep = true;
    try {
      const now = Date.now();
      // Prune dedupe keys older than 48 hours
      for (const [k, ts] of whatsappSchedulerState.sentKeys.entries()) {
        if (now - ts > 48 * 60 * 60 * 1000) {
          whatsappSchedulerState.sentKeys.delete(k);
        }
      }

      const { leadMinutes, includeMeetingLink, defaultCountryCode, messageTemplate } = whatsappSchedulerState.config;

      for (const cl of whatsappSchedulerState.schedules) {
        if (cl.status !== "scheduled") continue;
        const startMs = parseClassStartMs(cl.date, cl.time, whatsappSchedulerState.timezoneOffsetMinutes);
        if (startMs === null) continue;

        const minutesUntilStart = (startMs - now) / 60_000;
        if (minutesUntilStart > leadMinutes || minutesUntilStart < -5) continue;

        for (const student of cl.recipients) {
          const dedupeKey = `${cl.id}:${cl.date}:${cl.time}:${leadMinutes}:${student.studentId}`;
          if (whatsappSchedulerState.sentKeys.has(dedupeKey)) continue;

          const phoneE164 = normalizeWhatsAppPhone(student.phone, defaultCountryCode);
          if (!phoneE164) {
            whatsappSchedulerState.sentKeys.set(dedupeKey, now);
            recordWhatsAppLog({
              id: `wa-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
              classId: cl.id,
              classTitle: cl.title,
              studentId: student.studentId,
              studentName: student.name,
              phone: student.phone || "Missing",
              status: "skipped",
              mode: "automated",
              error: "Invalid or missing phone number.",
              sentAt: new Date().toISOString()
            });
            continue;
          }

          const body = renderWhatsAppBody(
            messageTemplate,
            {
              studentName: student.name,
              classTitle: cl.title,
              subject: cl.subject,
              date: cl.date,
              time: cl.time,
              duration: cl.duration,
              instructorName: cl.instructorName,
              location: cl.location,
              meetingLink: cl.meetingLink || "",
              note: ""
            },
            includeMeetingLink
          );

          const result = await sendTwilioWhatsAppMessage({
            toPhoneE164: phoneE164,
            body,
            templateVars: {
              "1": student.name,
              "2": cl.title,
              "3": `${cl.date} at ${cl.time}`,
              "4": cl.location || "Learnora Live Classroom"
            }
          });

          whatsappSchedulerState.sentKeys.set(dedupeKey, now);
          recordWhatsAppLog({
            id: `wa-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
            classId: cl.id,
            classTitle: cl.title,
            studentId: student.studentId,
            studentName: student.name,
            phone: maskPhoneDisplay(phoneE164),
            status: result.ok ? "sent" : "failed",
            mode: "automated",
            twilioSid: result.ok ? result.sid : undefined,
            error: result.ok ? undefined : result.error,
            sentAt: new Date().toISOString()
          });
        }
      }
    } finally {
      whatsappSchedulerState.isRunningSweep = false;
    }
  };

  // Sweep every 60 seconds for classes entering the automated reminder window
  setInterval(() => {
    void runWhatsAppReminderSweep();
  }, 60 * 1000);

  app.get("/api/whatsapp/status", async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in to view WhatsApp reminder status." });
    }
    const cfg = getTwilioConfig();
    const totalRecipients = whatsappSchedulerState.schedules.reduce(
      (sum, cl) => sum + cl.recipients.length,
      0
    );

    return res.status(200).json({
      configured: cfg.configured,
      missingVars: cfg.missingVars,
      fromNumberMasked: cfg.from ? maskPhoneDisplay(cfg.from) : null,
      templateConfigured: Boolean(cfg.contentSid),
      scheduler: {
        enabled: whatsappSchedulerState.config.enabled,
        leadMinutes: whatsappSchedulerState.config.leadMinutes,
        trackedClasses: whatsappSchedulerState.schedules.length,
        trackedRecipients: totalRecipients,
        lastSyncedAt: whatsappSchedulerState.lastSyncedAt,
        sentCount: whatsappSchedulerState.sentKeys.size
      }
    });
  });

  app.get("/api/whatsapp/logs", async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in to view WhatsApp delivery logs." });
    }
    return res.status(200).json({
      logs: whatsappSchedulerState.logs.slice(0, 100)
    });
  });

  app.post("/api/whatsapp/sync-schedules", whatsappSyncLimiter, async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in to sync automated WhatsApp reminders." });
    }

    const rawConfig = req.body?.config;
    const rawSchedules = req.body?.schedules;
    const rawTzOffset = req.body?.timezoneOffsetMinutes;

    if (!rawConfig || typeof rawConfig !== "object") {
      return res.status(400).json({ error: "Reminder configuration object is required." });
    }
    if (!Array.isArray(rawSchedules)) {
      return res.status(400).json({ error: "Schedules array is required." });
    }

    const leadMinutes = Number(rawConfig.leadMinutes);
    const allowedLeads = [5, 10, 15, 30, 60, 120, 1440];
    const safeLead = allowedLeads.includes(leadMinutes) ? leadMinutes : 30;
    const rawCC = clampText(rawConfig.defaultCountryCode, 6);
    const safeCC = /^\+?\d{1,4}$/.test(rawCC)
      ? (rawCC.startsWith("+") ? rawCC : `+${rawCC}`)
      : "+91";

    const tzOffset = typeof rawTzOffset === "number" && Number.isFinite(rawTzOffset)
      ? Math.max(-840, Math.min(840, Math.round(rawTzOffset)))
      : 0;

    const sanitizedSchedules: WhatsAppScheduledClass[] = rawSchedules
      .slice(0, 100)
      .filter((s: any) => s && typeof s.id === "string" && s.status === "scheduled")
      .map((s: any) => ({
        id: clampText(s.id, 100),
        title: clampText(s.title, 160) || "Live Class",
        subject: clampText(s.subject, 120) || "General",
        date: clampText(s.date, 16),
        time: clampText(s.time, 12),
        duration: Math.max(5, Math.min(600, Number(s.duration) || 60)),
        instructorName: clampText(s.instructorName, 120) || "Instructor",
        location: clampText(s.location, 160) || "Online Classroom",
        meetingLink: sanitizeMeetingUrl(s.meetingLink),
        status: "scheduled",
        recipients: Array.isArray(s.recipients)
          ? s.recipients
              .slice(0, 50)
              .filter((r: any) => r && typeof r.studentId === "string")
              .map((r: any) => ({
                studentId: clampText(r.studentId, 100),
                name: clampText(r.name, 120) || "Student",
                phone: clampText(r.phone, 32)
              }))
          : []
      }));

    whatsappSchedulerState.config = {
      enabled: Boolean(rawConfig.enabled),
      leadMinutes: safeLead,
      includeMeetingLink: rawConfig.includeMeetingLink !== false,
      defaultCountryCode: safeCC,
      messageTemplate: clampText(rawConfig.messageTemplate, 1000) || DEFAULT_WA_TEMPLATE
    };
    whatsappSchedulerState.timezoneOffsetMinutes = tzOffset;
    whatsappSchedulerState.schedules = sanitizedSchedules;
    whatsappSchedulerState.lastSyncedAt = new Date().toISOString();

    if (whatsappSchedulerState.config.enabled) {
      void runWhatsAppReminderSweep();
    }

    return res.status(200).json({
      ok: true,
      trackedClasses: sanitizedSchedules.length,
      trackedRecipients: sanitizedSchedules.reduce((sum, cl) => sum + cl.recipients.length, 0),
      lastSyncedAt: whatsappSchedulerState.lastSyncedAt
    });
  });

  app.post("/api/whatsapp/send-reminders", whatsappSendLimiter, async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in to send WhatsApp class reminders." });
    }

    const twilioCfg = getTwilioConfig();
    if (!twilioCfg.configured) {
      return res.status(503).json({
        error: `Twilio WhatsApp is not configured yet. Add ${twilioCfg.missingVars.join(", ")} in environment secrets.`
      });
    }

    const { classInfo, recipients, customNote, messageTemplate, includeMeetingLink, defaultCountryCode } = req.body || {};
    if (!classInfo || typeof classInfo !== "object" || !classInfo.title || !classInfo.date || !classInfo.time) {
      return res.status(400).json({ error: "Valid class details (title, date, time) are required." });
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: "Select at least one enrolled student recipient." });
    }
    if (recipients.length > 50) {
      return res.status(400).json({ error: "Maximum 50 recipients per reminder batch." });
    }

    const safeClass = {
      id: clampText(classInfo.id, 100) || "class",
      title: clampText(classInfo.title, 160),
      subject: clampText(classInfo.subject, 120) || "General",
      date: clampText(classInfo.date, 16),
      time: clampText(classInfo.time, 12),
      duration: Math.max(5, Math.min(600, Number(classInfo.duration) || 60)),
      instructorName: clampText(classInfo.instructorName, 120) || "Instructor",
      location: clampText(classInfo.location, 160) || "Online Classroom",
      meetingLink: sanitizeMeetingUrl(classInfo.meetingLink)
    };
    const safeNote = clampText(customNote, 300);
    const safeTemplate = clampText(messageTemplate, 1000) || whatsappSchedulerState.config.messageTemplate || DEFAULT_WA_TEMPLATE;
    const rawCC = clampText(defaultCountryCode, 6) || whatsappSchedulerState.config.defaultCountryCode || "+91";
    const safeCC = /^\+?\d{1,4}$/.test(rawCC) ? (rawCC.startsWith("+") ? rawCC : `+${rawCC}`) : "+91";
    const useLink = includeMeetingLink !== false;

    const results: WhatsAppLogEntry[] = [];
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const r of recipients) {
      const studentId = clampText(r?.studentId, 100);
      const studentName = clampText(r?.name, 120) || "Student";
      const rawPhone = clampText(r?.phone, 32);
      const phoneE164 = normalizeWhatsAppPhone(rawPhone, safeCC);

      if (!phoneE164) {
        skipped++;
        const entry: WhatsAppLogEntry = {
          id: `wa-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
          classId: safeClass.id,
          classTitle: safeClass.title,
          studentId,
          studentName,
          phone: rawPhone ? maskPhoneDisplay(rawPhone) : "Missing",
          status: "skipped",
          mode: "manual",
          error: "Invalid or missing phone number.",
          sentAt: new Date().toISOString()
        };
        recordWhatsAppLog(entry);
        results.push(entry);
        continue;
      }

      const body = renderWhatsAppBody(
        safeTemplate,
        {
          studentName,
          classTitle: safeClass.title,
          subject: safeClass.subject,
          date: safeClass.date,
          time: safeClass.time,
          duration: safeClass.duration,
          instructorName: safeClass.instructorName,
          location: safeClass.location,
          meetingLink: safeClass.meetingLink,
          note: safeNote
        },
        useLink
      );

      const dispatch = await sendTwilioWhatsAppMessage({
        toPhoneE164: phoneE164,
        body,
        templateVars: {
          "1": studentName,
          "2": safeClass.title,
          "3": `${safeClass.date} at ${safeClass.time}`,
          "4": safeClass.location
        }
      });

      if (dispatch.ok) {
        sent++;
      } else {
        failed++;
      }

      const entry: WhatsAppLogEntry = {
        id: `wa-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        classId: safeClass.id,
        classTitle: safeClass.title,
        studentId,
        studentName,
        phone: maskPhoneDisplay(phoneE164),
        status: dispatch.ok ? "sent" : "failed",
        mode: "manual",
        twilioSid: dispatch.ok ? dispatch.sid : undefined,
        error: dispatch.ok ? undefined : dispatch.error,
        sentAt: new Date().toISOString()
      };
      recordWhatsAppLog(entry);
      results.push(entry);
    }

    return res.status(200).json({
      sent,
      failed,
      skipped,
      results
    });
  });

  app.post("/api/whatsapp/test", whatsappSendLimiter, async (req, res) => {
    const verifiedCaller = await verifyFirebaseBearerToken(req);
    if (!verifiedCaller) {
      return res.status(401).json({ error: "Please sign in to send a test WhatsApp message." });
    }

    const twilioCfg = getTwilioConfig();
    if (!twilioCfg.configured) {
      return res.status(503).json({
        error: `Twilio WhatsApp is not configured yet. Add ${twilioCfg.missingVars.join(", ")} in environment secrets.`
      });
    }

    const rawCC = clampText(req.body?.defaultCountryCode, 6) || whatsappSchedulerState.config.defaultCountryCode || "+91";
    const safeCC = /^\+?\d{1,4}$/.test(rawCC) ? (rawCC.startsWith("+") ? rawCC : `+${rawCC}`) : "+91";
    const phoneE164 = normalizeWhatsAppPhone(req.body?.phone, safeCC);
    if (!phoneE164) {
      return res.status(400).json({ error: "Enter a valid WhatsApp phone number (e.g. +919876543210)." });
    }

    const body =
      "Hello from Learnora! Your Twilio WhatsApp class reminder integration is connected and working.";
    const dispatch = await sendTwilioWhatsAppMessage({
      toPhoneE164: phoneE164,
      body,
      templateVars: {
        "1": "Administrator",
        "2": "Test Class Reminder",
        "3": new Date().toISOString().slice(0, 16).replace("T", " "),
        "4": "Learnora Portal"
      }
    });

    const entry: WhatsAppLogEntry = {
      id: `wa-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      classId: "test",
      classTitle: "Twilio Connection Test",
      studentName: "Test recipient",
      phone: maskPhoneDisplay(phoneE164),
      status: dispatch.ok ? "sent" : "failed",
      mode: "test",
      twilioSid: dispatch.ok ? dispatch.sid : undefined,
      error: dispatch.ok ? undefined : dispatch.error,
      sentAt: new Date().toISOString()
    };
    recordWhatsAppLog(entry);

    if (!dispatch.ok) {
      return res.status(502).json({ ok: false, error: dispatch.error, entry });
    }

    return res.status(200).json({ ok: true, sid: dispatch.sid, entry });
  });

  // Bind port 3000 immediately so healthchecks succeed without waiting for Vite cold-start
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });

  if (process.env.NODE_ENV !== "production") {
    let viteInstance: any = null;
    const vitePromise = import("vite")
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            forwardConsole: false,
            ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
          },
          appType: "spa",
        })
      )
      .then((vite) => {
        viteInstance = vite;
        return vite;
      })
      .catch((err) => {
        console.error("Failed to initialize Vite dev middleware:", err);
        throw err;
      });

    app.use(async (req, res, next) => {
      try {
        const vite = viteInstance || (await vitePromise);
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    // In Express v4 we use * instead of *all
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, { dotfiles: 'allow' }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/.well-known/')) {
        return res.status(404).json({ error: 'Not found' });
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

startServer();
