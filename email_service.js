const nodemailer = require('nodemailer');

/**
 * Send inquiry email to company from user matching company contact form template
 */
async function sendInquiryEmail({ 
  userEmail, 
  userName = 'Website Visitor', 
  userPhone = 'Not provided', 
  userLocation = 'Not provided',
  productType = 'General Inquiry',
  solutionType = 'General Requirements',
  userMessage = '',
  messageHistory = [] 
}) {
  const companyRecipient = process.env.COMPANY_EMAIL || 'info.india@amfah.com';
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);

  const formattedHistory = messageHistory
    .slice(-6)
    .map(m => `${m.role === 'user' ? 'User' : 'Chatbot'}: ${m.content}`)
    .join('\n');

  // Build clean HTML email content matching company contact form layout
  const transcriptHtml = messageHistory
    .slice(-6)
    .map(m => `
      <div style="margin-bottom: 8px; padding: 8px 12px; background: ${m.role === 'user' ? '#e2e8f0' : '#f1f5f9'}; border-radius: 6px;">
        <strong>${m.role === 'user' ? 'User' : 'Chatbot'}:</strong> ${m.content}
      </div>
    `).join('');

  const emailSubject = `🔔 New Customer Inquiry from ${userName} (${userEmail}) [AMFAH]`;
  const emailHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #cbd5e1; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #1d4ed8; margin-top: 0; border-bottom: 2px solid #3b82f6; padding-bottom: 10px;">AMFAH — Customer Inquiry Details</h2>
      <p style="color: #334155; font-size: 14px;">A new customer inquiry has been submitted via the website:</p>
      
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
        <tr>
          <td style="padding: 10px; background: #f8fafc; font-weight: bold; width: 35%; border: 1px solid #e2e8f0;">Full Name:</td>
          <td style="padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0;">${userName}</td>
        </tr>
        <tr>
          <td style="padding: 10px; background: #ffffff; font-weight: bold; border: 1px solid #e2e8f0;">Business Email:</td>
          <td style="padding: 10px; background: #ffffff; border: 1px solid #e2e8f0;"><a href="mailto:${userEmail}" style="color: #1d4ed8;">${userEmail}</a></td>
        </tr>
        <tr>
          <td style="padding: 10px; background: #f8fafc; font-weight: bold; border: 1px solid #e2e8f0;">Phone Number:</td>
          <td style="padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0;">${userPhone}</td>
        </tr>
        <tr>
          <td style="padding: 10px; background: #ffffff; font-weight: bold; border: 1px solid #e2e8f0;">Location:</td>
          <td style="padding: 10px; background: #ffffff; border: 1px solid #e2e8f0;">${userLocation}</td>
        </tr>
        <tr>
          <td style="padding: 10px; background: #f8fafc; font-weight: bold; border: 1px solid #e2e8f0;">What do you need?:</td>
          <td style="padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; font-weight: 600; color: #1d4ed8;">${productType}</td>
        </tr>
        <tr>
          <td style="padding: 10px; background: #ffffff; font-weight: bold; border: 1px solid #e2e8f0;">Requirement For:</td>
          <td style="padding: 10px; background: #ffffff; border: 1px solid #e2e8f0;">${solutionType}</td>
        </tr>
        ${userMessage ? `
        <tr>
          <td style="padding: 10px; background: #f8fafc; font-weight: bold; border: 1px solid #e2e8f0;">Message / Details:</td>
          <td style="padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0;">${userMessage}</td>
        </tr>
        ` : ''}
        <tr>
          <td style="padding: 10px; background: #ffffff; font-weight: bold; border: 1px solid #e2e8f0;">Date & Time:</td>
          <td style="padding: 10px; background: #ffffff; border: 1px solid #e2e8f0;">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</td>
        </tr>
      </table>

      ${transcriptHtml ? `
      <h3 style="color: #0f172a; margin-bottom: 8px;">Recent Chat Context:</h3>
      <div style="margin-top: 10px;">
        ${transcriptHtml}
      </div>
      ` : ''}

      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
      <p style="font-size: 0.8em; color: #64748b; margin: 0;">This inquiry was automatically dispatched by the AMFAH Web Inquiry System.</p>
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
          name: userName,
          user_name: userName,
          email: userEmail,
          user_email: userEmail,
          phone: userPhone,
          user_phone: userPhone,
          location: userLocation,
          user_location: userLocation,
          productType: productType,
          product_type: productType,
          solutionType: solutionType,
          solution_type: solutionType,
          subject: emailSubject,
          message: userMessage || formattedHistory || 'Inquiry received from website visitor',
          message_history: formattedHistory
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
      from: `"AMFAH Inquiry" <${smtpUser}>`,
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
    console.log(`USER NAME: ${userName}`);
    console.log(`USER EMAIL: ${userEmail}`);
    console.log(`PHONE: ${userPhone}`);
    console.log(`LOCATION: ${userLocation}`);
    console.log(`PRODUCT TYPE: ${productType}`);
    console.log(`SOLUTION TYPE: ${solutionType}`);
    console.log(`MESSAGE: ${userMessage}`);
    console.log(`======================================================\n`);
    return { success: true, simulated: true, recipient: companyRecipient };
  }
}

module.exports = { sendInquiryEmail };
