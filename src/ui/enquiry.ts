import { PROJECT } from '../data/project';

export const INTERESTS = [
  'Studio',
  '1 BHK',
  '2 BHK',
  '2.5 BHK',
  'Duplex penthouse',
  'Retail / showroom',
  'Investment / leasing',
  'Not sure yet',
] as const;

export interface EnquiryContext {
  unit?: string;
  interest?: string;
  brochure?: string;
}

export function waLink(text: string): string {
  return `https://wa.me/${PROJECT.whatsapp}?text=${encodeURIComponent(text)}`;
}

export interface EnquiryData {
  name: string;
  phone: string;
  email?: string;
  interest: string;
  unit?: string;
  message?: string;
  pref: string;
}

export function buildEnquiry(d: EnquiryData, brochureTitle?: string) {
  const lines = [
    `Hello Siban team, I’d like to know more${d.unit ? ` about ${d.unit}` : ''}.`,
    `Name: ${d.name}`,
    `Mobile: ${d.phone}`,
    d.email ? `Email: ${d.email}` : null,
    `Interested in: ${d.interest}`,
    d.unit ? `Home: ${d.unit}` : null,
    brochureTitle ? `Downloaded: ${brochureTitle}` : null,
    d.message ? `Message: ${d.message}` : null,
    `Reply on: ${d.pref}`,
  ].filter(Boolean);
  const text = lines.join('\n');
  const mail = `mailto:${PROJECT.email}?subject=${encodeURIComponent(
    `Siban enquiry${d.unit ? ` – ${d.unit}` : ''}`,
  )}&body=${encodeURIComponent(text)}`;
  return { text, mail, wa: waLink(text) };
}

export function validEnquiry(d: Partial<EnquiryData> & { consent?: boolean }): string | null {
  if (!d.name?.trim() || !/^[+\d][\d\s-]{7,}$/.test((d.phone || '').trim()))
    return 'Please add your name and a valid mobile number.';
  if (!d.consent) return 'Please tick the consent box so we can reply.';
  return null;
}
