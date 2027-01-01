/**
 * Envio de e-mail — tudo sai pelo Resend, sem endereço direto exposto no site.
 *
 * OWNER_EMAIL: caixa que recebe os contatos do formulário.
 * RESEND_FROM: remetente verificado no Resend. Enquanto não houver domínio
 *              próprio, fica o domínio de teste (onboarding@resend.dev), que
 *              só entrega para a caixa dona da conta Resend.
 */

const CONTACT_FALLBACK = "carnoblox@gmail.com";
const FROM_FALLBACK = "Carnoblox Store <onboarding@resend.dev>";

export function getContactEmail(): string {
  const configured = (process.env.OWNER_EMAIL ?? process.env.CONTACT_EMAIL ?? "").trim();
  return (configured || CONTACT_FALLBACK).toLowerCase();
}

export function getResendFrom(): string {
  const configured = (process.env.RESEND_FROM ?? "").trim();
  return configured || FROM_FALLBACK;
}
