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

async function sendMail({ to, subject, text, html }) {
  const { user } = getEmailConfig();
  const transporter = createTransporter();

  return transporter.sendMail({
    from: `"AUS-NCC Portal" <${user}>`,
    to,
    subject,
    text,
    html,
  });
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

  return sendMail({ to, subject, text, html });
}

/**
 * Non-blocking email sent after an Active/Enrolled NCC Cadet completes onboarding.
 */
async function sendCadetWelcomeEmail({ to, name, regimentalNo, unit, department }) {
  const { frontendUrl } = getEmailConfig();
  const unitName = unit === '62AB' ? '62 Assam Bn NCC' : '3 Assam Bn NCC';
  const loginUrl = `${frontendUrl}/login/cadet?unit=${unit}&mode=login`;

  const subject = `Welcome to AUS-NCC Portal — ${regimentalNo} (${unitName})`;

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

  return sendMail({ to, subject, text, html });
}

module.exports = {
  sendMail,
  sendOtpEmail,
  sendCandidateSelectionEmail,
  sendCadetWelcomeEmail,
};
