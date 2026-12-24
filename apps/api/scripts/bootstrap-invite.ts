import { PrismaClient } from '@prisma/client';
import { issueBootstrapInvitation } from '../../../packages/database/src/issue-bootstrap-invitation';
import { betaInvitationEmailHtml } from '../src/mail/email-templates';

type MailDeliveryStatus = 'accepted' | 'not_configured' | 'provider_error' | 'network_error';

async function sendBootstrapInvite(email: string, inviteUrl: string, webUrl: string): Promise<MailDeliveryStatus> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return 'not_configured';
  const from = process.env.RESEND_FROM?.trim() || 'Maximus Kratos <onboarding@resend.dev>';
  const { subject, html, text } = betaInvitationEmailHtml(webUrl, inviteUrl);

  let res: Response;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [email], subject, html, text }),
    });
  } catch {
    return 'network_error';
  }
  return res.ok ? 'accepted' : 'provider_error';
}

async function main() {
  const webUrl = process.env.WEB_URL?.trim();
  if (!webUrl) {
    throw new Error('WEB_URL is required so the invitation email can point at this environment.');
  }

  const prisma = new PrismaClient();
  try {
    const issued = await issueBootstrapInvitation(prisma, {
      email: process.env.MK_SUPER_ADMIN_EMAIL ?? '',
      env: process.env.MK_BOOTSTRAP_ENV ?? '',
      expectedDatabase: process.env.MK_BOOTSTRAP_DATABASE ?? '',
      databaseUrl: process.env.DATABASE_URL ?? '',
      reissue: process.env.MK_BOOTSTRAP_REISSUE === '1',
    });

    const inviteUrl = `${webUrl.replace(/\/$/, '')}/invitar#${issued.rawToken}`;
    const mailStatus = await sendBootstrapInvite(issued.email, inviteUrl, webUrl);
    await prisma.betaInvitation.update({
      where: { id: issued.invitationId },
      data: { lastMailStatus: mailStatus, lastMailAt: new Date() },
    });

    process.stdout.write(
      `Bootstrap invitation ${issued.status} for ${issued.email}. mail=${mailStatus}. requestId=${issued.requestId}.\n`,
    );
    if (mailStatus !== 'accepted') {
      process.stderr.write(
        'Invitation stored, but the provider did not accept the email. Configure Resend and re-run with MK_BOOTSTRAP_REISSUE=1.\n',
      );
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
