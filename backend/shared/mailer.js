const nodemailer = require('nodemailer');

function getEmailConfig() {
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').trim();
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
  return { user, pass, frontendUrl };
}

function createTransporter() {
  const { user, pass } = getEmailConfig();
  if (!user || !pass) {
    const err = new Error(
      'Email service is not configured yet (missing EMAIL_USER or EMAIL_PASS in backend/.env).'
    );
    err.statusCode = 503;
    throw err;
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

function getAdminNotifyEmail(unit) {
  const unitKey = unit === '62AB' ? 'EMAIL_ADMIN_62AB' : 'EMAIL_ADMIN_3AB';
  return (
    process.env[unitKey] ||
    process.env.EMAIL_ADMIN_COMMON ||
    process.env.EMAIL_USER ||
    ''
  ).trim();
}

function normalizeEmailList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const email = String(item || '').trim().toLowerCase();
    if (!email || !email.includes('@') || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

async function getUnitAdminEmails(unit, { excludeEmail } = {}) {
  const excluded = String(excludeEmail || '').trim().toLowerCase();
  try {
    if (unit === '3AB' || unit === '62AB') {
      const Admin = require('../modules/users/admin.model');
      const docs = await Admin.find({
        unit,
        status: 'active',
        roles: { $in: ['cto', 'suo'] },
      })
        .select('email roles')
        .lean();
      // Exclude pure lead_admin accounts so the developer is not spammed with unit traffic
      const filtered = docs
        .filter((d) => !d.roles?.includes('lead_admin'))
        .map((d) => String(d.email || '').trim().toLowerCase())
        .filter((em) => em && em !== excluded);
      const list = normalizeEmailList(filtered);
      if (list.length > 0) return list;
    }
  } catch (err) {
    console.warn('[MAILER] Unit admin lookup failed, falling back to env:', err.message);
  }
  const fallback = getAdminNotifyEmail(unit);
  if (!fallback || fallback.toLowerCase() === excluded) return [];
  return [fallback.toLowerCase()];
}

async function getUnitCtoReplyTo(unit) {
  try {
    if (unit === '3AB' || unit === '62AB') {
      const Admin = require('../modules/users/admin.model');
      const docs = await Admin.find({
        unit,
        status: 'active',
        roles: 'cto',
      })
        .select('email roles')
        .lean();
      const filtered = docs
        .filter((d) => !d.roles?.includes('lead_admin'))
        .map((d) => d.email);
      const list = normalizeEmailList(filtered);
      if (list.length > 0) return list[0];
    }
  } catch (err) {
    console.warn('[MAILER] Unit CTO reply-to lookup failed:', err.message);
  }
  const envKey = unit === '62AB' ? 'EMAIL_ADMIN_62AB' : unit === '3AB' ? 'EMAIL_ADMIN_3AB' : null;
  return envKey && process.env[envKey] ? process.env[envKey].trim() : '';
}

async function sendMail({ to, bcc, replyTo, subject, text, html }) {
  const { user } = getEmailConfig();
  const transporter = createTransporter();

  const mailOptions = {
    from: `"AUS-NCC Portal" <${user}>`,
    to: to || user,
    subject,
    text,
    html,
  };
  if (bcc && (Array.isArray(bcc) ? bcc.length > 0 : String(bcc).trim())) {
    mailOptions.bcc = bcc;
  }
  if (replyTo && String(replyTo).trim()) {
    mailOptions.replyTo = String(replyTo).trim();
  }

  return transporter.sendMail(mailOptions);
}

/**
 * Blocking transactional email: 4-digit Email Verification OTP.
 */
async function sendOtpEmail({ to, name, otp, purposeLabel }) {
  const recipientName = name ? name.trim() : 'Applicant';
  const subject = `AUS-NCC Portal: Your 4-Digit Verification Code (${otp})`;

  const text = [
    `Jai Hind ${recipientName},`,
    '',
    `Your 4-digit verification code for ${purposeLabel} is: ${otp}`,
    '',
    'This code will expire in 5 minutes and can only be used once (maximum 4 attempts).',
    'If you did not request this code, please ignore this email.',
    '',
    'Regards,',
    'AUS-NCC Portal Administration',
    'Assam University Silchar',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC Portal • Email Verification</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">Assam University Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${recipientName}</strong>,</p>
        <p>Use the following 4-digit OTP to verify your email address for <strong>${purposeLabel}</strong>:</p>
        <div style="background: #f8fafc; border: 2px dashed #1a237e; border-radius: 8px; text-align: center; padding: 16px; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 10px; color: #1a237e;">${otp}</span>
        </div>
        <p style="font-size: 13px; color: #475569;">
          This code is valid for <strong>5 minutes</strong> (maximum 4 attempts). Do not share this code with anyone.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  return sendMail({ to, subject, text, html });
}

/**
 * Non-blocking email sent after 1st-Year Candidate completes onboarding & gets Chest Number.
 */
async function sendCandidateSelectionEmail({ to, name, chestNo, admissionNo, unit, cycleYear }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/selection/login?unit=${unit}`;

  const subject = `AUS-NCC Enrollment: Your Chest Number (${chestNo}) & Selection Process`;

  const text = [
    `Jai Hind ${name},`,
    '',
    `Your Candidate Onboarding for ${unitName} (${cycleYear} Intake) is complete!`,
    '',
    `Assigned Chest Number: ${chestNo}`,
    `Admission / Student ID: ${admissionNo}`,
    `Login Portal: ${loginUrl}`,
    '',
    '=== 5-STAGE NCC SELECTION PROCESS ===',
    'Stage 1: Candidate Registration — Completed',
    'Stage 2: Onboarding & Chest Number Allocation — Completed (Chest No: ' + chestNo + ')',
    'Stage 3: Physical & Aptitude Trials — 1.6 km Run, Push-ups, Written Test & Personal Interview',
    'Stage 4: Merit List Publication — Selected / Waiting List published on your Candidate Dashboard',
    'Stage 5: Regimental Number Submission — Selected candidates submit DG NCC Regimental No. to enter Central Cadet Directory',
    '',
    'Keep your Chest Number safe for ground trials and dashboard login.',
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal, Assam University Silchar',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 19px;">AUS-NCC Enrollment • ${unitName}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">Cycle ${cycleYear} • Candidate Onboarding Confirmed</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${name}</strong>,</p>
        <p>Your enrollment profile is complete. Please save your official Chest Number for physical trials and portal access:</p>

        <div style="background: #eef2ff; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0;">
          <div style="font-size: 12px; color: #475569; text-transform: uppercase;">Assigned Chest Number</div>
          <div style="font-size: 24px; font-weight: 800; color: #1a237e; letter-spacing: 1px;">${chestNo}</div>
          <div style="font-size: 13px; color: #334155; margin-top: 6px;">Admission ID: <strong>${admissionNo}</strong> • Unit: <strong>${unitName}</strong></div>
        </div>

        <h3 style="font-size: 15px; color: #1a237e; margin: 20px 0 10px;">5-Stage Selection Process</h3>
        <ol style="padding-left: 20px; margin: 0 0 20px; font-size: 13px; color: #334155;">
          <li><strong>Stage 1 — Candidate Registration:</strong> Completed</li>
          <li><strong>Stage 2 — Onboarding &amp; Chest Number:</strong> Completed (<strong>${chestNo}</strong>)</li>
          <li><strong>Stage 3 — Ground &amp; Aptitude Trials:</strong> 1.6 km Run, Push-ups, Written Evaluation &amp; Interview</li>
          <li><strong>Stage 4 — Merit List Publication:</strong> Results &amp; Waiting List published on your Candidate Dashboard</li>
          <li><strong>Stage 5 — Final Enrollment:</strong> Submit your DG NCC Regimental No. to unlock the Cadet Room</li>
        </ol>

        <p style="margin-bottom: 20px;">
          <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Candidate Dashboard →
          </a>
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = await getUnitCtoReplyTo(unit);
  return sendMail({ to, replyTo, subject, text, html });
}

/**
 * Non-blocking email sent after an Active/Enrolled NCC Cadet completes onboarding.
 */
async function sendCadetWelcomeEmail({ to, name, regimentalNo, unit, department }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/login/cadet?unit=${unit}&mode=login`;

  const subject = `Welcome to AUS-NCC Portal: ${regimentalNo} (${unitName})`;

  const text = [
    `Jai Hind ${name},`,
    '',
    `Welcome to the official AUS-NCC Portal (${unitName}). Your cadet profile is now active!`,
    '',
    'Your Login & Cadet Details:',
    `- Regimental No. (Login ID): ${regimentalNo}`,
    `- Registered Email: ${to}`,
    `- Battalion: ${unitName}`,
    department ? `- Department: ${department}` : null,
    `- Cadet Login URL: ${loginUrl}`,
    '',
    'You can now access your Cadet Dashboard for GPS parade attendance, notice board circulars, study materials, and camp nominations.',
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal, Assam University Silchar',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 19px;">Welcome to AUS-NCC Portal</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Assam University Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${name}</strong>,</p>
        <p>Your cadet profile is verified and active. Keep these official login details handy:</p>

        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          <div><strong>Regimental No. (Login ID):</strong> ${regimentalNo}</div>
          <div><strong>Registered Email:</strong> ${to}</div>
          <div><strong>Battalion:</strong> ${unitName}</div>
          ${department ? `<div><strong>Department:</strong> ${department}</div>` : ''}
        </div>

        <p>Use your Cadet Dashboard to mark live parade attendance, view Battalion notices, practice B/C certificate tests, and apply for camps.</p>

        <p style="margin: 20px 0;">
          <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Sign In to Cadet Room →
          </a>
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = await getUnitCtoReplyTo(unit);
  return sendMail({ to, replyTo, subject, text, html });
}

/**
 * Non-blocking email sent after an authorized Refreshment Vendor completes onboarding.
 */
async function sendVendorWelcomeEmail({ to, name, canteen, registration, unit }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/vendor/login?unit=${unit}`;

  const subject = `Welcome to AUS-NCC Vendor Portal: ${canteen || name} (${unitName})`;

  const text = [
    `Jai Hind ${name},`,
    '',
    `Your refreshment vendor profile for ${unitName} is now verified and active.`,
    '',
    'Your Registered Vendor Details:',
    canteen ? `- Establishment / Canteen: ${canteen}` : null,
    registration ? `- Trade / Shop Reg No. (Login ID): ${registration}` : null,
    `- Registered Email: ${to}`,
    `- Assigned Battalion: ${unitName}`,
    `- Vendor Portal URL: ${loginUrl}`,
    '',
    'You can now log in to track refreshment delivery records and billing payouts.',
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal, Assam University Silchar',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 19px;">AUS-NCC Vendor Refreshment Station</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Assam University Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${name}</strong>,</p>
        <p>Your vendor account has been onboarded and verified. Keep your login details below for billing and refreshment tracking:</p>

        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          ${canteen ? `<div><strong>Canteen / Establishment:</strong> ${canteen}</div>` : ''}
          ${registration ? `<div><strong>Registration No.:</strong> ${registration}</div>` : ''}
          <div><strong>Registered Email:</strong> ${to}</div>
          <div><strong>Battalion:</strong> ${unitName}</div>
        </div>

        <p style="margin: 20px 0;">
          <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Vendor Portal →
          </a>
        </p>

        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = await getUnitCtoReplyTo(unit);
  return sendMail({ to, replyTo, subject, text, html });
}

/**
 * Non-blocking email sent when an admin updates a cadet's Rank or Status
 * (CDH-01 in Cadet Directory Hub & CIS-04 in 2nd-Year Rank Selection).
 */
async function sendCadetStatusOrRankEmail({ to, name, regimentalNo, unit, changes = [] }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/login/cadet?unit=${unit}&mode=login`;

  const changeLines = changes
    .filter((c) => c && c.label && c.to !== undefined)
    .map((c) => ({
      label: c.label,
      from: c.from || '—',
      to: c.to,
    }));

  const isRankOnly = changeLines.length === 1 && /rank/i.test(changeLines[0].label);
  const subject = isRankOnly
    ? `AUS-NCC Rank Update: ${changeLines[0].to} (${unitName})`
    : `AUS-NCC Record Update: ${regimentalNo || name} (${unitName})`;

  const text = [
    `Jai Hind ${name || 'Cadet'},`,
    '',
    `Your official AUS-NCC record under ${unitName} has been updated:`,
    regimentalNo ? `Regimental No.: ${regimentalNo}` : null,
    '',
    ...changeLines.map((c) => `- ${c.label}: ${c.from} -> ${c.to}`),
    '',
    `Sign in to your Cadet Portal for details: ${loginUrl}`,
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal Administration, Assam University Silchar',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const rowsHtml = changeLines
    .map(
      (c) => `
        <div style="margin: 6px 0;">
          <strong>${c.label}:</strong> ${c.from} &rarr; <span style="color: #1a237e; font-weight: 700;">${c.to}</span>
        </div>`
    )
    .join('');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC Portal • Official Record Update</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Assam University Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${name || 'Cadet'}</strong>,</p>
        <p>Your official service record has been updated by the unit administration:</p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          ${regimentalNo ? `<div style="margin-bottom: 6px;"><strong>Regimental No.:</strong> ${regimentalNo}</div>` : ''}
          ${rowsHtml}
        </div>
        <p style="margin: 20px 0;">
          <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Cadet Room →
          </a>
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = await getUnitCtoReplyTo(unit);
  return sendMail({ to, replyTo, subject, text, html });
}

/**
 * Non-blocking BCC batch emails for 1 April Annual Cadet Promotion (CDH-02).
 * Sends up to 3 separate BCC emails — one per cohort.
 */
async function sendPromotionBatchEmails({ unit, cohorts = {} }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/login/cadet?unit=${unit}&mode=login`;

  const definitions = [
    {
      key: 'firstToSecond',
      subject: `AUS-NCC 1 April Promotion: Promoted to 2nd Year (${unitName})`,
      heading: 'Promoted to 2nd Year Cadet',
      body: 'Congratulations! As part of the 1 April Annual NCC Promotion, you have been promoted from 1st Year to 2nd Year (B-Certificate preparation cohort).',
    },
    {
      key: 'secondToThird',
      subject: `AUS-NCC 1 April Promotion: Promoted to 3rd Year (${unitName})`,
      heading: 'Promoted to 3rd Year Cadet',
      body: 'Congratulations! As part of the 1 April Annual NCC Promotion, you have been promoted from 2nd Year to 3rd Year (C-Certificate preparation cohort).',
    },
    {
      key: 'thirdToAlumni',
      subject: `AUS-NCC 1 April Transition: Welcome to Alumni Roll (${unitName})`,
      heading: 'Transitioned to Alumni Status',
      body: 'Thank you for your dedicated service to NCC at Assam University Silchar. As part of the 1 April Annual Transition, your record has been moved to Alumni status.',
    },
  ];

  let sent = 0;
  let skipped = 0;
  const batchesSent = [];

  for (const def of definitions) {
    const rawEmails = Array.isArray(cohorts[def.key]) ? cohorts[def.key] : [];
    const validEmails = normalizeEmailList(rawEmails);
    skipped += Math.max(0, rawEmails.length - validEmails.length);

    if (validEmails.length === 0) continue;

    const text = [
      'Jai Hind Cadets,',
      '',
      def.body,
      '',
      `Unit: ${unitName}`,
      `Portal Login: ${loginUrl}`,
      '',
      'Unity and Discipline,',
      'AUS-NCC Portal Administration, Assam University Silchar',
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${def.heading}</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • 1 April Annual Promotion</p>
        </div>
        <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
          <p style="margin-top: 0;">Jai Hind,</p>
          <p>${def.body}</p>
          <p style="margin: 20px 0;">
            <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
              Open Cadet Room →
            </a>
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
            Unity and Discipline • एकता और अनुशासन<br/>
            AUS-NCC Department Portal, Assam University Silchar
          </p>
        </div>
      </div>
    `;

    const replyTo = await getUnitCtoReplyTo(unit);
    await sendMail({ bcc: validEmails, replyTo, subject: def.subject, text, html });
    sent += validEmails.length;
    batchesSent.push({ cohort: def.key, count: validEmails.length });
  }

  return { sent, skipped, batchesSent };
}

/**
 * Non-blocking BCC batch email for Cadet Intake Final Selection Status (CIS-01).
 */
async function sendIntakeStatusBatchEmails({ unit, cycleYear = '2026-2027', status, emails = [] }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/selection/login?unit=${unit}`;
  const validEmails = normalizeEmailList(emails);
  const skipped = Math.max(0, emails.length - validEmails.length);

  if (validEmails.length === 0) {
    return { sent: 0, skipped };
  }

  const copyMap = {
    selected: {
      subject: `AUS-NCC Enrollment Result (${cycleYear}): SELECTED (${unitName})`,
      heading: 'Congratulations — You Are Selected!',
      badgeColor: '#15803d',
      badgeText: 'SELECTED IN MERIT LIST',
      body: 'Congratulations! You have been selected in the final NCC enrollment merit list. Please log in to your Candidate Dashboard to download the official enrollment form, submit the physical copy to your SUO, and later enter your DG NCC Regimental Number once issued.',
    },
    waiting_list: {
      subject: `AUS-NCC Enrollment Result (${cycleYear}): Waiting List (${unitName})`,
      heading: 'Enrollment Status: Waiting List',
      badgeColor: '#b45309',
      badgeText: 'WAITING LIST',
      body: 'You have been placed on the Waiting List for the current NCC enrollment cycle. Please keep checking your Candidate Dashboard and email for further updates if a seat opens up.',
    },
    disqualified: {
      subject: `AUS-NCC Enrollment Result (${cycleYear}): Not Selected (${unitName})`,
      heading: 'Enrollment Status: Not Selected',
      badgeColor: '#475569',
      badgeText: 'NOT SELECTED',
      body: 'Thank you for participating in the NCC enrollment trials at Assam University Silchar. We regret to inform you that you were not selected in this cycle. We appreciate your effort and encourage you to stay engaged with campus activities.',
    },
  };

  const cfg = copyMap[status];
  if (!cfg) {
    return { sent: 0, skipped: emails.length };
  }

  const text = [
    'Jai Hind Candidate,',
    '',
    `Status: ${cfg.badgeText}`,
    cfg.body,
    '',
    `Candidate Dashboard: ${loginUrl}`,
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal Administration, Assam University Silchar',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${cfg.heading}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Cycle ${cycleYear}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <div style="display: inline-block; background: ${cfg.badgeColor}; color: #ffffff; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 14px;">
          ${cfg.badgeText}
        </div>
        <p style="margin-top: 0;">Jai Hind,</p>
        <p>${cfg.body}</p>
        <p style="margin: 20px 0;">
          <a href="${loginUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Candidate Dashboard →
          </a>
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = await getUnitCtoReplyTo(unit);
  await sendMail({ bcc: validEmails, replyTo, subject: cfg.subject, text, html });
  return { sent: validEmails.length, skipped };
}

/**
 * Non-blocking 3-Milestone progress alert sent to common SUO / Admin email
 * (CIS-02 Offline Form Submitted & CIS-03 Regimental No. Entered).
 */
async function sendSuoMilestoneEmail({
  to,
  unit,
  cycleYear = '2026-2027',
  stageLabel,
  submittedCount,
  totalCount,
  milestoneType,
}) {
  const { frontendUrl } = getEmailConfig();
  const recipientList = Array.isArray(to)
    ? normalizeEmailList(to)
    : to
    ? normalizeEmailList(String(to).split(','))
    : await getUnitAdminEmails(unit);
  if (recipientList.length === 0) return { skipped: true };
  const recipient = recipientList.join(',');

  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const remaining = Math.max(0, totalCount - submittedCount);
  const adminUrl = `${frontendUrl}/dashboard/selection`;

  const milestoneTitleMap = {
    first: '1st Entry Received',
    half: 'Midpoint Reached (~50%)',
    complete: 'All Submissions Completed (100%)',
  };
  const milestoneTitle = milestoneTitleMap[milestoneType] || 'Progress Update';

  const subject = `AUS-NCC Intake Alert [${milestoneTitle}]: ${stageLabel} (${submittedCount}/${totalCount}) (${unit})`;

  const text = [
    `Jai Hind SUO / Admin (${unitName}),`,
    '',
    `Milestone Alert for Cycle ${cycleYear}: ${stageLabel}`,
    `Milestone: ${milestoneTitle}`,
    `Progress: ${submittedCount} of ${totalCount} selected candidate(s) completed (${remaining} remaining).`,
    '',
    `Review on Admin Dashboard: ${adminUrl}`,
    '',
    'AUS-NCC Portal System Alert',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">Intake Milestone Alert • ${milestoneTitle}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Cycle ${cycleYear}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind SUO / Admin,</p>
        <p><strong>Stage:</strong> ${stageLabel}</p>
        <div style="background: #eef2ff; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0;">
          <div style="font-size: 22px; font-weight: 800; color: #1a237e;">${submittedCount} / ${totalCount} Completed</div>
          <div style="font-size: 13px; color: #475569; margin-top: 4px;">${remaining} candidate(s) remaining</div>
        </div>
        <p style="margin: 20px 0;">
          <a href="${adminUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Cadet Intake Panel →
          </a>
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Automated 3-milestone alert (1st • Halfway • Complete) — AUS-NCC Portal
        </p>
      </div>
    </div>
  `;

  return sendMail({ to: recipient, subject, text, html });
}

/**
 * Non-blocking BCC broadcast email when Admin publishes a Camp Notice or Institutional Event.
 * Only 1 SMTP send per published notice (~20-40/year total).
 */
async function sendCampOrEventNoticeEmail({
  kind = 'camp', // 'camp' | 'event'
  unit = '3AB',
  title,
  dateLabel = '',
  venue = '',
  summary = '',
  emails = [],
}) {
  const { frontendUrl } = getEmailConfig();
  const validEmails = normalizeEmailList(emails);
  const skipped = Math.max(0, emails.length - validEmails.length);

  if (validEmails.length === 0) {
    return { sent: 0, skipped };
  }

  const isCamp = kind === 'camp';
  const unitName = isCamp
    ? (unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC')
    : 'Assam University Silchar (3AB & 62AB)';
  const portalUrl = `${frontendUrl}/dashboard`;
  const kindLabel = isCamp ? 'Camp Notice' : 'Institutional Event';
  const ctaLabel = isCamp ? 'View Notice →' : 'View Event Notice →';
  const subject = `AUS-NCC ${kindLabel}: ${title}`;

  const text = [
    `Jai Hind Cadets (${unitName}),`,
    '',
    `A new ${kindLabel} has been published on the AUS-NCC Portal Notice Board:`,
    `Title: ${title}`,
    dateLabel ? `Schedule: ${dateLabel}` : null,
    venue ? `Venue: ${venue}` : null,
    summary ? `\n${summary}` : null,
    '',
    `View full details: ${portalUrl}`,
    '(If your session has expired, log in first to open your Notice Board.)',
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal Administration, Assam University Silchar',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC ${kindLabel}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind Cadets,</p>
        <p>A new <strong>${kindLabel.toLowerCase()}</strong> has been posted on your <strong>Notice Board</strong>:</p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          <div style="font-weight: 700; font-size: 15px; color: #0f172a; margin-bottom: 6px;">${title}</div>
          ${dateLabel ? `<div><strong>Schedule:</strong> ${dateLabel}</div>` : ''}
          ${venue ? `<div><strong>Venue:</strong> ${venue}</div>` : ''}
          ${summary ? `<p style="margin: 8px 0 0; font-size: 13px; color: #334155;">${summary}</p>` : ''}
        </div>
        <p style="margin: 20px 0;">
          <a href="${portalUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            ${ctaLabel}
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b; margin-top: -8px;">
          If your session has expired, log in first to open your Notice Board.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = unit === '3AB' || unit === '62AB' ? await getUnitCtoReplyTo(unit) : '';
  await sendMail({ bcc: validEmails, replyTo, subject, text, html });
  return { sent: validEmails.length, skipped };
}

/**
 * Non-blocking BCC email sent to nominated cadets when Admin selects them for a camp.
 * Reminds cadets to complete the hardcopy camp form signed by Medical Officer (Doctor) & Registrar Sir.
 */
async function sendCampNominationEmail({
  unit = '3AB',
  title,
  dateLabel = '',
  location = '',
  instructions = '',
  circularDocUrl = '',
  emails = [],
}) {
  const { frontendUrl } = getEmailConfig();
  const validEmails = normalizeEmailList(emails);
  const skipped = Math.max(0, emails.length - validEmails.length);

  if (validEmails.length === 0) {
    return { sent: 0, skipped };
  }

  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const portalUrl = `${frontendUrl}/dashboard`;
  const subject = `AUS-NCC Camp Selection: Nominated for ${title} (${unit})`;

  const text = [
    `Jai Hind Cadets (${unitName}),`,
    '',
    `Congratulations! You have been NOMINATED / SELECTED for the following camp:`,
    `Camp: ${title}`,
    dateLabel ? `Dates: ${dateLabel}` : null,
    location ? `Location: ${location}` : null,
    '',
    'REQUIRED NEXT STEPS:',
    '1. Collect / download the offline hardcopy camp joining form.',
    '2. Obtain signatures from the Medical Officer (Doctor) and the Registrar Sir.',
    '3. Submit the signed hardcopy form to the SUO / NCC Office.',
    '4. Log in to the portal -> Nominations tab and tick the Form checkbox once submitted.',
    instructions ? `\nInstructions: ${instructions}` : null,
    circularDocUrl ? `\nCamp Form / Circular: ${circularDocUrl}` : null,
    '',
    `Open Portal: ${portalUrl}`,
    '',
    'Unity and Discipline,',
    'AUS-NCC Portal Administration, Assam University Silchar',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">Camp Nomination Confirmed</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • Assam University Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind,</p>
        <p>Congratulations! You have been <strong>nominated / selected</strong> for:</p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #16a34a; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          <div style="font-weight: 700; font-size: 15px; color: #0f172a; margin-bottom: 6px;">${title}</div>
          ${dateLabel ? `<div><strong>Dates:</strong> ${dateLabel}</div>` : ''}
          ${location ? `<div><strong>Location:</strong> ${location}</div>` : ''}
        </div>
        <h4 style="margin: 16px 0 8px; color: #1a237e; font-size: 14px;">Next Steps (Offline Camp Form)</h4>
        <ol style="padding-left: 20px; margin: 0 0 16px; font-size: 13px; color: #334155;">
          <li>Collect or download the offline hardcopy camp joining form.</li>
          <li>Get signatures from the <strong>Medical Officer (Doctor)</strong> and <strong>Registrar Sir</strong>.</li>
          <li>Submit the signed hardcopy form to the SUO / NCC Office.</li>
          <li>Open your <strong>Nominations</strong> tab and tick the <strong>Form</strong> checkbox once submitted.</li>
        </ol>
        ${instructions ? `<p style="font-size: 13px; color: #334155;"><strong>Instructions:</strong> ${instructions}</p>` : ''}
        <p style="margin: 20px 0;">
          <a href="${portalUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open Nominations Tab →
          </a>
          ${circularDocUrl ? `<a href="${circularDocUrl}" style="display: inline-block; margin-left: 8px; background: #ffffff; color: #1a237e; border: 1px solid #1a237e; text-decoration: none; padding: 9px 14px; border-radius: 6px; font-weight: 700; font-size: 13px;">Download Form</a>` : ''}
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Unity and Discipline • एकता और अनुशासन<br/>
          AUS-NCC Department Portal, Assam University Silchar
        </p>
      </div>
    </div>
  `;

  const replyTo = unit === '3AB' || unit === '62AB' ? await getUnitCtoReplyTo(unit) : '';
  await sendMail({ bcc: validEmails, replyTo, subject, text, html });
  return { sent: validEmails.length, skipped };
}

/**
 * 3-milestone alert (first / half / complete) to unit's active CTO & SUO
 * when cadets vote/express interest on a Camp or volunteer for an Event.
 */
async function sendActivityMilestoneEmail({
  to,
  unit,
  kind = 'camp', // 'camp' | 'event'
  title,
  submittedCount,
  totalCount,
  milestoneType,
}) {
  const { frontendUrl } = getEmailConfig();
  const recipientList = Array.isArray(to)
    ? normalizeEmailList(to)
    : to
    ? normalizeEmailList(String(to).split(','))
    : await getUnitAdminEmails(unit);
  if (recipientList.length === 0) return { skipped: true };

  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const kindLabel = kind === 'event' ? 'Event' : 'Camp';
  const remaining = Math.max(0, totalCount - submittedCount);
  const adminUrl = `${frontendUrl}/dashboard/events`;

  const milestoneTitleMap = {
    first: '1st Cadet Entry Received',
    half: 'Midpoint Reached (~50%)',
    complete: 'All Cadets Responded (100%)',
  };
  const milestoneTitle = milestoneTitleMap[milestoneType] || 'Progress Update';
  const subject = `AUS-NCC ${kindLabel} Alert: ${milestoneTitle} (${submittedCount}/${totalCount}) (${unit})`;

  const text = [
    `Jai Hind CTO / SUO (${unitName}),`,
    '',
    `${kindLabel}: ${title}`,
    `Milestone: ${milestoneTitle}`,
    `Progress: ${submittedCount} of ${totalCount} active cadet(s) responded (${remaining} remaining).`,
    '',
    `Open ${kindLabel} Console: ${adminUrl}`,
    '',
    'Automated 3-milestone alert (1st, Halfway, Complete): AUS-NCC Portal',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${kindLabel} Milestone: ${milestoneTitle}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind CTO / SUO,</p>
        <p><strong>${kindLabel}:</strong> ${title}</p>
        <div style="background: #eef2ff; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0;">
          <div style="font-size: 22px; font-weight: 800; color: #1a237e;">${submittedCount} / ${totalCount} Responded</div>
          <div style="font-size: 13px; color: #475569; margin-top: 4px;">${remaining} cadet(s) remaining in ${unitName}</div>
        </div>
        <p style="margin: 20px 0;">
          <a href="${adminUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Open ${kindLabel} Console →
          </a>
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Automated 3-milestone alert (1st, Halfway, Complete) · AUS-NCC Portal
        </p>
      </div>
    </div>
  `;

  return sendMail({ to: recipientList.join(','), subject, text, html });
}

/**
 * Alert to unit's active CTO & SUO when a vendor submits a payment claim or a refreshment bill is logged.
 */
async function sendVendorSubmissionAlertEmail({
  to,
  unit,
  submissionType = 'payment', // 'payment' | 'bill'
  vendorName = '',
  canteen = '',
  amount = 0,
  reference = '',
  dateLabel = '',
  items = '',
  submittedBy = '',
}) {
  const { frontendUrl } = getEmailConfig();
  const recipientList = Array.isArray(to)
    ? normalizeEmailList(to)
    : to
    ? normalizeEmailList(String(to).split(','))
    : await getUnitAdminEmails(unit);
  if (recipientList.length === 0) return { skipped: true };

  const unitName = unit === '62AB' ? '62 Assam Girls Bn NCC' : '3 Assam Bn NCC';
  const typeLabel = submissionType === 'bill' ? 'Refreshment Bill Uploaded' : 'Vendor Payment Claim';
  const adminUrl = `${frontendUrl}/dashboard/users?tab=vendors`;
  const subject = `AUS-NCC Vendor Alert: ${typeLabel} (${unit})`;

  const lines = [
    `Jai Hind CTO / SUO (${unitName}),`,
    '',
    `A new ${typeLabel.toLowerCase()} requires your review:`,
    vendorName ? `- Vendor: ${vendorName}${canteen ? ` (${canteen})` : ''}` : null,
    submittedBy ? `- Submitted By: ${submittedBy}` : null,
    dateLabel ? `- Date: ${dateLabel}` : null,
    `- Amount: Rs. ${amount}`,
    reference ? `- Reference: ${reference}` : null,
    items ? `- Supplied Items: ${items}` : null,
    '',
    `Review on Admin Dashboard: ${adminUrl}`,
    '',
    'AUS-NCC Portal System Alert',
  ].filter(Boolean);

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${typeLabel}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind CTO / SUO,</p>
        <p>A new <strong>${typeLabel.toLowerCase()}</strong> has been submitted for your unit:</p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #1a237e; padding: 14px 18px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
          ${vendorName ? `<div><strong>Vendor:</strong> ${vendorName}${canteen ? ` (${canteen})` : ''}</div>` : ''}
          ${submittedBy ? `<div><strong>Submitted By:</strong> ${submittedBy}</div>` : ''}
          ${dateLabel ? `<div><strong>Date:</strong> ${dateLabel}</div>` : ''}
          <div><strong>Amount:</strong> ₹${amount}</div>
          ${reference ? `<div><strong>Reference:</strong> ${reference}</div>` : ''}
          ${items ? `<div><strong>Supplied Items:</strong> ${items}</div>` : ''}
        </div>
        <p style="margin: 20px 0;">
          <a href="${adminUrl}" style="display: inline-block; background: #1a237e; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px;">
            Review in Vendor Console →
          </a>
        </p>
      </div>
    </div>
  `;

  return sendMail({ to: recipientList.join(','), subject, text: lines.join('\n'), html });
}

async function getLeadAdminEmails() {
  try {
    const Admin = require('../modules/users/admin.model');
    const docs = await Admin.find({ roles: 'lead_admin', status: { $ne: 'suspended' } })
      .select('email')
      .lean();
    const list = normalizeEmailList(docs.map((d) => d.email));
    if (list.length > 0) return list;
  } catch {
    // Fallback to env sender below
  }
  const { user } = getEmailConfig();
  return user ? [user.toLowerCase()] : [];
}

function getLeadSignatureText() {
  return [
    'Regards,',
    'Raza Alam',
    'Lead Admin, AUS-NCC Portal',
    'Assam University, Silchar',
  ].join('\n');
}

function getLeadSignatureHtml() {
  return `
    <div style="margin-top: 20px; font-size: 13px; color: #334155; line-height: 1.5;">
      Regards,<br/>
      <strong>Raza Alam</strong><br/>
      Lead Admin, AUS-NCC Portal<br/>
      Assam University, Silchar
    </div>
  `;
}

/**
 * Officer Invitation Email (does NOT list assigned services; services appear on login).
 */
async function sendAdminInviteEmail({ to, name, tempPassword, unit, role }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const roleLabel = role === 'suo' ? 'SUO' : 'CTO';
  const loginUrl = `${frontendUrl}/login?unit=${unit}`;

  const subject = `AUS-NCC Portal: Your Officer Account Credentials (${unitName})`;

  const text = [
    `Jai Hind ${name},`,
    '',
    `Your officer account has been created for ${unitName} (${roleLabel}) on the AUS-NCC Portal.`,
    'Use the credentials below to sign in for the first time:',
    '',
    `Portal URL: ${loginUrl}`,
    `Username (Email): ${to}`,
    `Temporary Password: ${tempPassword}`,
    '',
    'For security, you will be asked to set your own password immediately on your first login.',
    'Your allotted dashboard services will appear automatically once you sign in.',
    '',
    getLeadSignatureText(),
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC Portal: Officer Account</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • ${roleLabel}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${name}</strong>,</p>
        <p>Your officer account has been created for <strong>${unitName} (${roleLabel})</strong> on the AUS-NCC Portal. Use the credentials below to sign in for the first time:</p>
        <div style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 14px 0; margin: 18px 0; font-size: 14px;">
          <div style="margin-bottom: 6px;"><strong>Portal URL:</strong> <a href="${loginUrl}" style="color: #1a237e;">${loginUrl}</a></div>
          <div style="margin-bottom: 6px;"><strong>Username (Email):</strong> <span style="font-family: monospace; font-weight: 700;">${to}</span></div>
          <div><strong>Temporary Password:</strong> <span style="font-family: monospace; font-weight: 700;">${tempPassword}</span></div>
        </div>
        <p style="font-size: 13px; color: #475569;">
          For security, you will be asked to set your own password immediately on your first login. Your allotted dashboard services will appear automatically once you sign in.
        </p>
        ${getLeadSignatureHtml()}
      </div>
    </div>
  `;

  return sendMail({ to, subject, text, html });
}

/**
 * Confirmation receipt sent to Lead Admin whenever an authorized handover is submitted.
 */
async function sendHandoverReceiptEmail({
  unit,
  role,
  outgoingName,
  outgoingEmail,
  incomingName,
  incomingEmail,
  submittedAtLabel,
  requiresApproval = true,
}) {
  const recipients = await getLeadAdminEmails();
  if (recipients.length === 0) return { skipped: true };

  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const roleLabel = role === 'suo' ? 'SUO' : 'CTO';
  const subject = requiresApproval
    ? `AUS-NCC Handover Pending Approval: ${unit} ${roleLabel}`
    : `AUS-NCC Handover Submitted: ${unit} ${roleLabel} Transition`;

  const actionNote = requiresApproval
    ? 'NO invitation email has been sent yet. Review the incoming name and email inside Role Management, then click Approve & Send Invite (or Cancel Handover if anything is incorrect).'
    : 'Allow Handover permission has been reset to off automatically. You can review or cancel the pending handover inside System Administration → Role Management.';

  const text = [
    'A role handover authorized by you has just been submitted:',
    '',
    `Unit / Role: ${unitName} (${roleLabel})`,
    `Outgoing Officer: ${outgoingName} (${outgoingEmail})`,
    `Incoming Officer: ${incomingName} (${incomingEmail})`,
    `Submitted On: ${submittedAtLabel}`,
    'Account Cutoff: Outgoing suspends after incoming officer completes first login.',
    '',
    actionNote,
    '',
    getLeadSignatureText(),
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC Role Handover ${requiresApproval ? 'Pending Approval' : 'Submitted'}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #fcd34d;">${unitName} • ${roleLabel}</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">A role handover authorized by you has just been submitted:</p>
        <div style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 14px 0; margin: 16px 0; font-size: 14px;">
          <div style="margin-bottom: 6px;"><strong>Unit / Role:</strong> ${unitName} (${roleLabel})</div>
          <div style="margin-bottom: 6px;"><strong>Outgoing Officer:</strong> ${outgoingName} (<span style="font-family: monospace; font-size: 12px;">${outgoingEmail}</span>)</div>
          <div style="margin-bottom: 6px;"><strong>Incoming Officer:</strong> ${incomingName} (<span style="font-family: monospace; font-size: 12px;">${incomingEmail}</span>)</div>
          <div style="margin-bottom: 6px;"><strong>Submitted On:</strong> ${submittedAtLabel}</div>
          <div><strong>Account Cutoff:</strong> Outgoing suspends after incoming officer completes first login.</div>
        </div>
        <p style="font-size: 13px; color: #475569;">
          ${actionNote}
        </p>
      </div>
    </div>
  `;

  return sendMail({ to: recipients.join(','), subject, text, html });
}

/**
 * 4-digit OTP email specifically for Admin/Officer Forgot Password.
 */
async function sendAdminPasswordResetOtpEmail({ to, name, otp }) {
  const recipientName = name ? name.trim() : 'Officer';
  const subject = 'AUS-NCC Portal: Password Reset OTP';

  const text = [
    `Jai Hind ${recipientName},`,
    '',
    `Use the 4-digit code below to reset your officer account password: ${otp}`,
    '',
    'This code expires in 5 minutes (maximum 4 attempts).',
    'If you did not request a password reset, please ignore this email or contact Lead Admin.',
    '',
    getLeadSignatureText(),
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1a237e; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px;">AUS-NCC Portal: Password Reset OTP</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">Assam University, Silchar</p>
      </div>
      <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
        <p style="margin-top: 0;">Jai Hind <strong>${recipientName}</strong>,</p>
        <p>Use the 4-digit code below to reset your officer account password. This code expires in <strong>5 minutes</strong> (maximum 4 attempts).</p>
        <div style="border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; text-align: center; padding: 18px 0; margin: 18px 0;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 10px; font-family: monospace; color: #1a237e;">${otp}</span>
        </div>
        <p style="font-size: 13px; color: #475569;">If you did not request a password reset, please ignore this email or contact Lead Admin.</p>
        ${getLeadSignatureHtml()}
      </div>
    </div>
  `;

  return sendMail({ to, subject, text, html });
}

module.exports = {
  getAdminNotifyEmail,
  getUnitAdminEmails,
  getUnitCtoReplyTo,
  sendMail,
  sendOtpEmail,
  sendCandidateSelectionEmail,
  sendCadetWelcomeEmail,
  sendVendorWelcomeEmail,
  sendCadetStatusOrRankEmail,
  sendPromotionBatchEmails,
  sendIntakeStatusBatchEmails,
  sendSuoMilestoneEmail,
  sendActivityMilestoneEmail,
  sendVendorSubmissionAlertEmail,
  sendCampOrEventNoticeEmail,
  sendCampNominationEmail,
  sendAdminInviteEmail,
  sendHandoverReceiptEmail,
  sendAdminPasswordResetOtpEmail,
};
