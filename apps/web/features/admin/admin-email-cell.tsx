'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import styles from './admin-dossier.module.css';

function initialsFrom(email: string, name?: string | null): string {
  const src = name?.trim() || email;
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase() || 'MK';
}

export function AdminEmailCell({
  email,
  name,
  showAvatar = true,
  allowCopy = true,
}: {
  email: string;
  name?: string | null;
  showAvatar?: boolean;
  allowCopy?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in insecure context
    }
  }

  return (
    <div className={styles.identityCell}>
      {showAvatar ? (
        <span className={styles.avatar} aria-hidden="true">
          {initialsFrom(email, name)}
        </span>
      ) : null}
      <div className={styles.identityText}>
        {name?.trim() ? <span className={styles.identityName}>{name.trim()}</span> : null}
        <span className={styles.identityEmail} title={email}>
          {email}
        </span>
      </div>
      {allowCopy ? (
        <button
          type="button"
          className={styles.copyBtn}
          aria-label={copied ? `Correo ${email} copiado` : `Copiar correo ${email}`}
          title={copied ? 'Copiado' : 'Copiar correo'}
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
}

export function humanizeLeadSource(source: string | null | undefined): string {
  const key = (source ?? '').trim().toLowerCase();
  if (!key || key === 'contact' || key === 'contacto') return 'Contacto';
  if (key === 'events' || key === 'eventos') return 'Eventos';
  if (key === 'pricing' || key === 'precios') return 'Precios';
  if (key === 'ikigai') return 'IKIGAI';
  return source!.trim();
}
