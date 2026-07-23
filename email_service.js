const nodemailer = require('nodemailer');

/**
 * Send inquiry email to company from user
 */
async function sendInquiryEmail({ userEmail, userName = 'Website Visitor', userPhone = 'Not provided', messageHistory = [] }) {
  const companyRecipient = process.env.COMPANY_EMAIL || 'info.india@amfah.com';
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);

  // Build clean HTML email content
  const transcriptHtml = messageHistory
    .slice(-6)
    .map(m => `
      <div style="margin-bottom: 8px; padding: 8px 12px; background: ${m.role === 'user' ? '#e2e8f0' : '#f1f5f9'}; border-radius: 6px;">
        <strong>${m.role === 'user' ? 'User' : 'Chatbot'}:</strong> ${m.content}
      </div>
    `).join('');

  const emailSubject = `🔔 New Customer Inquiry from ${userEmail} [AMFAH Chatbot]`;
  const emailHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #1d4ed8; margin-top: 0;">AMFAH Web Chatbot — Customer Inquiry</h2>
      <p>A user submitted their email address during a chatbot conversation on <strong>Amfah.com</strong>.</p>
      
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
        <tr>
          <td style="padding: 8px; background: #f8fafc; font-weight: bold; width: 30%;">User Email:</td>
          <td style="padding: 8px; background: #f8fafc;"><a href="mailto:${userEmail}">${userEmail}</a></td>
        </tr>
        <tr>
          <td style="padding: 8px; background: #ffffff; font-weight: bold;">User Name:</td>
          <td style="padding: 8px; background: #ffffff;">${userName}</td>
        </tr>
        <tr>
          <td style="padding: 8px; background: #f8fafc; font-weight: bold;">Phone:</td>
          <td style="padding: 8px; background: #f8fafc;">${userPhone}</td>
        </tr>
        <tr>
          <td style="padding: 8px; background: #ffffff; font-weight: bold;">Date & Time:</td>
          <td style="padding: 8px; background: #ffffff;">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
        </tr>
      </table>

      <h3>Chat Conversation Context:</h3>
      <div style="margin-top: 10px;">
        ${transcriptHtml || '<p style="color: #64748b;">No recent chat transcript.</p>'}
      </div>

      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="font-size: 0.8em; color: #64748b;">This inquiry was automatically dispatched by the AMFAH AI Chatbot System.</p>
    </div>
  `;

  const emailjsServiceId = process.env.EMAILJS_SERVICE_ID;
  const emailjsTemplateId = process.env.EMAILJS_TEMPLATE_ID;
  const emailjsPublicKey = process.env.EMAILJS_PUBLIC_KEY || process.env.EMAILJS_USER_ID;
  const emailjsPrivateKey = process.env.EMAILJS_PRIVATE_KEY;

  // 1. Try EmailJS API if credentials provided
  if (emailjsServiceId && emailjsTemplateId && emailjsPublicKey) {
    try {
      const payload = {
        service_id: emailjsServiceId,
        template_id: emailjsTemplateId,
        user_id: emailjsPublicKey,
        ...(emailjsPrivateKey ? { accessToken: emailjsPrivateKey } : {}),
        template_params: {
          to_email: companyRecipient,
          user_email: userEmail,
          user_name: userName,
          user_phone: userPhone,
          subject: emailSubject,
          message: messageHistory.slice(-6).map(m => `${m.role === 'user' ? 'User' : 'Chatbot'}: ${m.content}`).join('\n')
        }
      };

      const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        console.log(`[EmailJS Sent] Message sent to ${companyRecipient}`);
        return { success: true, provider: 'EmailJS', recipient: companyRecipient };
      } else {
        const errTxt = await response.text();
        console.error(`[EmailJS Failed] Status ${response.status}: ${errTxt}`);
      }
    } catch (err) {
      console.error('[EmailJS Request Error]', err.message);
    }
  }

  // 2. Try Nodemailer SMTP if credentials provided
  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    const info = await transporter.sendMail({
      from: `"AMFAH Chatbot" <${smtpUser}>`,
      to: companyRecipient,
      replyTo: userEmail,
      subject: emailSubject,
      html: emailHtml
    });

    console.log(`[Email Sent] Message sent to ${companyRecipient}: ${info.messageId}`);
    return { success: true, provider: 'Nodemailer', messageId: info.messageId, recipient: companyRecipient };
  } else {
    // Development fallback (log email content)
    console.log(`\n======================================================`);
    console.log(`[SIMULATED EMAIL DISPATCH] (No EmailJS or SMTP credentials configured in .env)`);
    console.log(`TO: ${companyRecipient}`);
    console.log(`SUBJECT: ${emailSubject}`);
    console.log(`USER EMAIL: ${userEmail}`);
    console.log(`======================================================\n`);
    return { success: true, simulated: true, recipient: companyRecipient };
  }
}

module.exports = { sendInquiryEmail };
