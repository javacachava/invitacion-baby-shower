import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Bot, Send, RefreshCw, Users, CheckCircle2, XCircle, Clock,
  Armchair, Utensils, GlassWater, Cake, Sparkles, Copy, Link2,
  AlertTriangle, BarChart2, Star, Search, Zap,
} from 'lucide-react';
import { fetchDefaultEvent } from '../../services/events';
import { getRedemptionStats } from '../../services/redemptions';
import { fetchAllGuests } from '../../services/guests';
import { getInvitationUrl } from '../../lib/qr';
import type { Event, DashboardStats, GuestWithRedemptions } from '../../types';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ActionButton {
  label: string;
  icon: 'copy' | 'link' | 'check' | 'seat';
  payload: string;
}

interface GuestCard {
  guest: GuestWithRedemptions;
  actions?: ActionButton[];
}

interface Message {
  id: string;
  from: 'user' | 'bot';
  text: string;
  table?: TableData;
  cards?: GuestCard[];
  alert?: 'warning' | 'success' | 'info';
  chips?: string[];
}

interface TableData {
  headers: string[];
  rows: string[][];
  highlight?: number; // column index to highlight
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function norm(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function hit(input: string, ...kw: string[]) {
  const n = norm(input);
  return kw.some(k => n.includes(norm(k)));
}

function personas(list: GuestWithRedemptions[]) {
  return list.reduce((s, g) => s + 1 + g.plus_ones, 0);
}

function pct(n: number, total: number) {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

function statusLabel(s: string) {
  switch (s) {
    case 'confirmed': return '✅ Confirmó';
    case 'declined':  return '❌ Declinó';
    case 'attended':  return '🎉 Asistió';
    default:          return '⏳ Pendiente';
  }
}

function formatTs(ts: string | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('es-SV', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
    timeZone: 'America/El_Salvador',
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Bot engine
// ─────────────────────────────────────────────────────────────────────────────

function buildBot(
  event: Event | null,
  stats: DashboardStats | null,
  guests: GuestWithRedemptions[],
  context: { lastGuest: GuestWithRedemptions | null }
) {
  const total = personas(guests);

  // ── Format helpers ────────────────────────────────────────────────────────

  function guestTable(list: GuestWithRedemptions[], extraCol?: { header: string; fn: (g: GuestWithRedemptions) => string }): TableData {
    const base: TableData = {
      headers: ['Nombre', 'Grupo', 'Pax', 'Estado', 'Silla'],
      rows: list.map(g => [
        g.name,
        g.group_name || '—',
        String(1 + g.plus_ones),
        statusLabel(g.status).replace(/^[^ ]+ /, ''), // strip emoji for table
        g.seat_number || '—',
      ]),
    };
    if (extraCol) {
      base.headers.push(extraCol.header);
      base.rows.forEach((row, i) => row.push(extraCol.fn(list[i])));
    }
    return base;
  }

  function groupTable(): TableData {
    const map = new Map<string, { conf: number; decl: number; pend: number; total: number }>();
    guests.forEach(g => {
      const key = g.group_name || '(Sin grupo)';
      if (!map.has(key)) map.set(key, { conf: 0, decl: 0, pend: 0, total: 0 });
      const e = map.get(key)!;
      const p = 1 + g.plus_ones;
      e.total += p;
      if (g.status === 'confirmed' || g.status === 'attended') e.conf += p;
      else if (g.status === 'declined') e.decl += p;
      else e.pend += p;
    });
    const rows = Array.from(map.entries())
      .sort((a, b) => b[1].conf - a[1].conf)
      .map(([name, s]) => [name, String(s.total), String(s.conf), `${pct(s.conf, s.total)}%`, String(s.decl), String(s.pend)]);
    return { headers: ['Grupo', 'Total', 'Conf.', '%', 'Decl.', 'Pend.'], rows, highlight: 3 };
  }

  function quotaTable(): TableData {
    const rows = guests.map(g => {
      const foodR  = g.redemptions?.filter(r => r.type === 'food'  && r.redeemed).length ?? 0;
      const drinkR = g.redemptions?.filter(r => r.type === 'drink' && r.redeemed).length ?? 0;
      const cakeR  = g.redemptions?.filter(r => r.type === 'cake'  && r.redeemed).length ?? 0;
      return [
        g.name,
        `${foodR}/${g.food_quota}`,
        `${drinkR}/${g.drink_quota}`,
        `${cakeR}/${g.cake_quota}`,
      ];
    });
    return { headers: ['Invitado', 'Comida', 'Bebida', 'Pastel'], rows };
  }

  // ── Single guest detail ───────────────────────────────────────────────────

  function guestDetail(g: GuestWithRedemptions): { text: string; cards: GuestCard[] } {
    context.lastGuest = g;
    const invUrl = getInvitationUrl(g.token);
    const lines = [
      `👤 **${g.name}**`,
      `Grupo: ${g.group_name || '—'}`,
      `Personas: ${1 + g.plus_ones}${g.plus_ones > 0 ? ` (${g.plus_ones} acompañante${g.plus_ones > 1 ? 's' : ''})` : ''}`,
      `Estado: ${statusLabel(g.status)}`,
      `Silla: ${g.seat_number || 'Sin asignar'}`,
      g.checked_in_at ? `Check-in: ${formatTs(g.checked_in_at)}` : '',
      g.rsvp_confirmed_at ? `RSVP: ${formatTs(g.rsvp_confirmed_at)}` : '',
      g.notes ? `Notas: ${g.notes}` : '',
      g.is_godparent ? `⭐ Padrino/Madrina de honor` : '',
    ].filter(Boolean).join('\n');

    return {
      text: lines,
      cards: [{
        guest: g,
        actions: [
          { label: 'Copiar link', icon: 'link', payload: invUrl },
          { label: 'Copiar nombre', icon: 'copy', payload: g.name },
        ],
      }],
    };
  }

  // ── Respond ───────────────────────────────────────────────────────────────

  function respond(input: string): Omit<Message, 'id' | 'from'> {
    const n = norm(input);
    const last = context.lastGuest;

    // ── Saludos ──────────────────────────────────────────────────────────
    if (hit(n, 'hola', 'buenas', 'hey', 'hi', 'buenos', 'saludos')) {
      return {
        text: `¡Hola! 👋 Soy tu asistente para el Baby Shower. Tengo acceso a datos en tiempo real de los **${guests.length} invitados** (${total} personas).\n\nPuedo buscar invitados, mostrar estadísticas, listar grupos, detectar problemas y más. ¿En qué te ayudo?`,
        chips: ['Resumen', 'Pendientes', 'Sin silla', '¿Qué falta?'],
      };
    }

    // ── Ayuda ────────────────────────────────────────────────────────────
    if (hit(n, 'ayuda', 'que puedes', 'que sabes', 'comandos', 'opciones', 'menu', 'que haces')) {
      return {
        text: [
          '**Preguntas que entiendo:**',
          '',
          '📊 **Estadísticas**',
          '• "resumen" · "estadísticas" · "cómo va"',
          '• "¿qué falta?" → checklist antes del evento',
          '',
          '👥 **Invitados**',
          '• "confirmados" · "pendientes" · "declinaron"',
          '• "llegaron" → check-in',
          '• "buscar [nombre]" o solo escribe el nombre',
          '• "grupos" → tabla por grupo',
          '• "grupo [nombre]" → invitados de ese grupo',
          '',
          '💺 **Sillas**',
          '• "sin silla" → confirmados sin asignar',
          '• "sillas" → resumen de asignación',
          '',
          '🍽️ **Consumos**',
          '• "comida" · "bebidas" · "pastel"',
          '• "consumos" → tabla completa',
          '',
          '⚡ **Acciones rápidas**',
          '• "link [nombre]" → copia su link',
          '• "alertas" → detecta problemas',
        ].join('\n'),
      };
    }

    // ── ¿Qué falta? / checklist pre-evento ───────────────────────────────
    if (hit(n, 'que falta', 'checklist', 'pendiente', 'que hay que hacer', 'preparacion', 'tareas')) {
      if (!stats) return { text: 'Cargando datos...' };
      const items: string[] = [];
      const sinSilla = guests.filter(g => !g.seat_number && (g.status === 'confirmed' || g.status === 'attended'));
      const sinResp  = guests.filter(g => g.status === 'invited');
      const totalSeats = event?.total_seats || 0;

      if (sinResp.length > 0)  items.push(`❌ **${personas(sinResp)} personas** aún no han confirmado (${sinResp.length} invitaciones)`);
      else                     items.push('✅ Todos los invitados respondieron el RSVP');

      if (sinSilla.length > 0) items.push(`❌ **${sinSilla.length} confirmados** sin silla asignada`);
      else                     items.push('✅ Todos los confirmados tienen silla');

      if (totalSeats > 0 && stats.confirmedRsvp > totalSeats)
        items.push(`⚠️ Hay **${stats.confirmedRsvp} confirmados** pero solo ${totalSeats} sillas — capacidad excedida`);
      else if (totalSeats > 0)
        items.push(`✅ Capacidad OK (${stats.confirmedRsvp}/${totalSeats})`);

      const pctResp = pct(stats.confirmedRsvp + stats.declinedRsvp, stats.totalGuests);
      items.push(`📊 Respuesta RSVP: **${pctResp}%** (${stats.totalGuests - stats.pendingRsvp}/${stats.totalGuests} personas)`);

      return {
        text: `**Checklist pre-evento:**\n\n${items.join('\n')}`,
        alert: sinResp.length > 0 || sinSilla.length > 0 ? 'warning' : 'success',
      };
    }

    // ── Alertas ──────────────────────────────────────────────────────────
    if (hit(n, 'alerta', 'problema', 'error', 'conflicto', 'issues')) {
      const issues: string[] = [];
      const sinSilla = guests.filter(g => !g.seat_number && (g.status === 'confirmed' || g.status === 'attended'));
      const sinResp  = guests.filter(g => g.status === 'invited');
      const totalSeats = event?.total_seats || 0;

      if (sinSilla.length > 0) issues.push(`💺 ${sinSilla.length} confirmados sin silla`);
      if (sinResp.length > 0)  issues.push(`⏳ ${sinResp.length} invitaciones sin responder`);
      if (totalSeats > 0 && stats && stats.confirmedRsvp > totalSeats)
        issues.push(`🚨 Capacidad excedida: ${stats.confirmedRsvp} confirmados > ${totalSeats} sillas`);

      // Duplicados de nombre
      const nameCount = new Map<string, number>();
      guests.forEach(g => nameCount.set(norm(g.name), (nameCount.get(norm(g.name)) || 0) + 1));
      const dupes = Array.from(nameCount.entries()).filter(([, c]) => c > 1).map(([n]) => n);
      if (dupes.length > 0) issues.push(`👥 Posibles nombres duplicados: ${dupes.join(', ')}`);

      if (issues.length === 0) return { text: '✅ Todo parece estar en orden. No hay alertas activas.', alert: 'success' };
      return {
        text: `⚠️ **${issues.length} alerta(s) detectada(s):**\n\n${issues.join('\n')}`,
        alert: 'warning',
        chips: sinSilla.length > 0 ? ['Sin silla', 'Pendientes'] : ['Pendientes'],
      };
    }

    // ── Resumen / estadísticas ────────────────────────────────────────────
    if (hit(n, 'resumen', 'estadistica', 'estadísticas', 'datos', 'como va', 'cómo va', 'overview')) {
      if (!stats || !event) return { text: 'Cargando datos...' };
      const totalSeats = event.total_seats || 0;
      const checkinPct = pct(stats.checkedIn, stats.confirmedRsvp);
      return {
        text: [
          `📊 **${event.title}**`,
          '',
          `👥 Total personas: **${stats.totalGuests}** (${guests.length} invitaciones)`,
          `✅ Confirmaron: **${stats.confirmedRsvp}** (${pct(stats.confirmedRsvp, stats.totalGuests)}%)`,
          `⏳ Pendientes: **${stats.pendingRsvp}**`,
          `❌ Declinaron: **${stats.declinedRsvp}**`,
          `🎉 Check-in: **${stats.checkedIn}** (${checkinPct}% de confirmados)`,
          totalSeats > 0 ? `💺 Sillas: **${stats.seatsAssigned}/${totalSeats}** (${pct(stats.seatsAssigned, totalSeats)}%)` : `💺 Con silla: **${stats.seatsAssigned}**`,
          `🍽️ Comida: **${stats.foodTotalQuantity}** · 🥤 Bebida: **${stats.drinkTotalQuantity}** · 🎂 Pastel: **${stats.cakeTotalQuantity}**`,
        ].join('\n'),
        chips: ['Grupos', '¿Qué falta?', 'Sin silla', 'Pendientes'],
      };
    }

    // ── Total ─────────────────────────────────────────────────────────────
    if (hit(n, 'cuantas personas', 'cuántas personas', 'total personas', 'cuantos invitados', 'cuántos invitados', 'total de personas')) {
      return { text: `👥 **${total} personas** en total (${guests.length} invitaciones + acompañantes).` };
    }

    // ── Confirmados ───────────────────────────────────────────────────────
    if (hit(n, 'confirmaron', 'confirmados', 'rsvp si', 'rsvp sí', 'cuantos confirmaron', 'quienes confirmaron', 'quiénes confirmaron')) {
      const list = guests.filter(g => g.status === 'confirmed' || g.status === 'attended');
      const p = personas(list);
      return {
        text: `✅ **${p} personas** confirmaron (${list.length} invitaciones, ${pct(p, total)}% del total).`,
        table: guestTable(list),
      };
    }

    // ── Declinaron ────────────────────────────────────────────────────────
    if (hit(n, 'declinaron', 'declinados', 'no van', 'no asistiran', 'no asistirán', 'rechazaron')) {
      const list = guests.filter(g => g.status === 'declined');
      if (list.length === 0) return { text: '🎉 ¡Nadie ha declinado hasta ahora!', alert: 'success' };
      return {
        text: `❌ **${personas(list)} personas** declinaron (${list.length} invitaciones).`,
        table: guestTable(list),
      };
    }

    // ── Pendientes sin confirmar ──────────────────────────────────────────
    if (hit(n, 'pendientes', 'sin confirmar', 'no confirmaron', 'no han confirmado', 'quienes faltan', 'falta confirmar', 'sin rsvp')) {
      const list = guests.filter(g => g.status === 'invited');
      if (list.length === 0) return { text: '🎉 ¡Todos respondieron! No hay pendientes.', alert: 'success' };
      const p = personas(list);
      return {
        text: `⏳ **${p} personas** aún no han confirmado (${list.length} invitaciones).`,
        table: guestTable(list, { header: 'Link', fn: g => getInvitationUrl(g.token) }),
      };
    }

    // ── Check-in / llegaron ───────────────────────────────────────────────
    if (hit(n, 'check-in', 'checkin', 'llegaron', 'asistieron', 'cuantos llegaron', 'hicieron checkin')) {
      const list = guests.filter(g => g.status === 'attended');
      if (list.length === 0) return { text: 'Aún no hay check-ins registrados.' };
      return {
        text: `🎉 **${personas(list)} personas** hicieron check-in (${list.length} invitaciones, ${pct(list.length, guests.length)}%).`,
        table: guestTable(list, { header: 'Hora', fn: g => formatTs(g.checked_in_at) }),
      };
    }

    // ── Sin silla (confirmados) ───────────────────────────────────────────
    if (hit(n, 'sin silla', 'no tienen silla', 'sin asiento', 'silla pendiente', 'sin asignar silla')) {
      const list = guests.filter(g => !g.seat_number && (g.status === 'confirmed' || g.status === 'attended'));
      if (list.length === 0) return { text: '✅ Todos los invitados confirmados tienen silla asignada.', alert: 'success' };
      return {
        text: `💺 **${list.length} invitados** confirmados sin silla asignada:`,
        table: guestTable(list),
        alert: 'warning',
      };
    }

    // ── Sillas asignadas ──────────────────────────────────────────────────
    if (hit(n, 'sillas asignadas', 'cuantas sillas', 'cuántas sillas', 'sillas ocupadas', 'asignacion de sillas')) {
      const withSeat = guests.filter(g => g.seat_number);
      const totalSeats = event?.total_seats || 0;
      return {
        text: `💺 **${withSeat.length} invitados** con silla asignada${totalSeats > 0 ? ` de ${totalSeats} disponibles (${pct(withSeat.length, totalSeats)}%)` : ''}.`,
        table: guestTable(withSeat),
      };
    }

    // ── Grupos tabla ──────────────────────────────────────────────────────
    if (hit(n, 'grupos', 'por grupo', 'tabla de grupos', 'estadísticas por grupo', 'estadisticas por grupo', 'confirmacion por grupo')) {
      return { text: `📊 **Confirmación por grupo** (${guests.length} invitaciones):`, table: groupTable() };
    }

    // ── Consumos ──────────────────────────────────────────────────────────
    if (hit(n, 'consumos', 'entregas', 'canjes', 'todo lo entregado')) {
      if (!stats) return { text: 'Cargando datos...' };
      return {
        text: [
          `🍽️ Comida entregada: **${stats.foodTotalQuantity}**`,
          `🥤 Bebidas entregadas: **${stats.drinkTotalQuantity}**`,
          `🎂 Pastel entregado: **${stats.cakeTotalQuantity}**`,
          `🎉 Check-ins: **${stats.checkedIn}**`,
        ].join('\n'),
      };
    }

    // ── Comida ────────────────────────────────────────────────────────────
    if (hit(n, 'comida', 'cuanta comida', 'cuánta comida', 'platos')) {
      return { text: `🍽️ Se han entregado **${stats?.foodTotalQuantity ?? 0} platos de comida** de ${guests.filter(g => g.status === 'attended').reduce((s, g) => s + g.food_quota, 0)} disponibles (confirmados con check-in).` };
    }

    // ── Bebidas ───────────────────────────────────────────────────────────
    if (hit(n, 'bebida', 'bebidas', 'cuantas bebidas', 'cuántas bebidas', 'drinks')) {
      return { text: `🥤 Se han entregado **${stats?.drinkTotalQuantity ?? 0} bebidas**.` };
    }

    // ── Pastel ────────────────────────────────────────────────────────────
    if (hit(n, 'pastel', 'cake', 'porciones', 'cuanto pastel')) {
      return { text: `🎂 Se han entregado **${stats?.cakeTotalQuantity ?? 0} porciones de pastel**.` };
    }

    // ── Cuotas / consumos por persona ─────────────────────────────────────
    if (hit(n, 'cuotas', 'quotas', 'cuota de', 'consumo de cada')) {
      return { text: `📋 Cuotas de consumo por invitado:`, table: quotaTable() };
    }

    // ── Padrinos ─────────────────────────────────────────────────────────
    if (hit(n, 'padrino', 'madrina', 'honor', 'godparent', 'invitado de honor', 'invitados de honor')) {
      const list = guests.filter(g => g.is_godparent);
      if (list.length === 0) return { text: 'No hay invitados marcados como padrino/madrina.' };
      const detail = guestDetail(list[0]);
      return { text: `⭐ **${list.length} padrino(s)/madrina(s)**:\n\n${detail.text}`, cards: detail.cards };
    }

    // ── Evento / fecha ────────────────────────────────────────────────────
    if (hit(n, 'evento', 'cuando es', 'cuándo es', 'fecha', 'lugar', 'donde es', 'dónde es', 'hora')) {
      if (!event) return { text: 'No se encontró información del evento.' };
      const date = new Date(event.event_date).toLocaleDateString('es-SV', { dateStyle: 'full', timeZone: 'America/El_Salvador' });
      const time = new Date(event.event_date).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador' });
      const daysLeft = Math.max(0, Math.ceil((new Date(event.event_date).getTime() - Date.now()) / 86400000));
      return {
        text: [
          `📅 **${event.title}**`,
          `📆 ${date} · ${time}`,
          `📍 ${event.location_name}`,
          daysLeft > 0 ? `⏰ Faltan **${daysLeft} días**` : '🎉 ¡El evento ya ocurrió!',
          event.total_seats ? `💺 Capacidad: ${event.total_seats} sillas` : '',
        ].filter(Boolean).join('\n'),
        alert: 'info',
      };
    }

    // ── Lista completa ────────────────────────────────────────────────────
    if (hit(n, 'todos los invitados', 'lista completa', 'lista de invitados', 'muestra todos', 'todos')) {
      return {
        text: `👥 Lista completa (**${guests.length} invitaciones**, ${total} personas):`,
        table: guestTable(guests),
      };
    }

    // ── Copiar link de último invitado ────────────────────────────────────
    if (hit(n, 'copia el link', 'copiar link', 'link de invitacion', 'link de invitación') && last) {
      return {
        text: `🔗 Link de **${last.name}**:\n${getInvitationUrl(last.token)}`,
        cards: [{ guest: last, actions: [{ label: 'Copiar link', icon: 'link', payload: getInvitationUrl(last.token) }] }],
      };
    }

    // ── Buscar link de alguien ────────────────────────────────────────────
    const linkMatch = n.match(/link (?:de |para )?(.{2,})/);
    if (linkMatch) {
      const query = norm(linkMatch[1]);
      const found = guests.filter(g => norm(g.name).includes(query));
      if (found.length === 1) {
        context.lastGuest = found[0];
        return {
          text: `🔗 Link de **${found[0].name}**:`,
          cards: [{ guest: found[0], actions: [{ label: 'Copiar link', icon: 'link', payload: getInvitationUrl(found[0].token) }] }],
        };
      }
      if (found.length > 1) return { text: `Encontré ${found.length} invitados con ese nombre:`, table: guestTable(found) };
      return { text: `No encontré a "${linkMatch[1]}".` };
    }

    // ── Buscar invitado por nombre (con prefijo explícito) ────────────────
    const searchMatch = n.match(/(?:buscar|busca|donde esta|dónde está|info de|datos de|quien es|quién es|muéstrame|muestrame)\s+(.{2,})/);
    if (searchMatch) {
      const query = norm(searchMatch[1]);
      const found = guests.filter(g => norm(g.name).includes(query));
      if (found.length === 0) return { text: `No encontré a "${searchMatch[1]}" en la lista.` };
      if (found.length === 1) {
        const d = guestDetail(found[0]);
        return { text: d.text, cards: d.cards };
      }
      return { text: `Encontré **${found.length} resultados** para "${searchMatch[1]}":`, table: guestTable(found) };
    }

    // ── Buscar grupo específico ───────────────────────────────────────────
    const groupMatch = n.match(/(?:grupo|invitados del grupo|lista del grupo|lista de|invitados de)\s+(.{2,})/);
    if (groupMatch) {
      const query = norm(groupMatch[1]);
      const list = guests.filter(g => norm(g.group_name || '').includes(query));
      if (list.length === 0) return { text: `No encontré el grupo "${groupMatch[1]}".` };
      const p = personas(list);
      return {
        text: `👥 **${list[0].group_name}** — ${p} personas (${list.length} invitaciones)`,
        table: guestTable(list),
      };
    }

    // ── Nombre directo (búsqueda libre — última opción antes de fallback) ─
    if (n.length >= 3 && !n.includes('?')) {
      const found = guests.filter(g => norm(g.name).includes(n));
      if (found.length === 1) {
        const d = guestDetail(found[0]);
        return { text: d.text, cards: d.cards };
      }
      if (found.length > 1 && found.length <= 10) {
        return { text: `Encontré **${found.length} invitados** que coinciden con "${input}":`, table: guestTable(found) };
      }
      // Also try group name
      const byGroup = guests.filter(g => norm(g.group_name || '').includes(n));
      if (byGroup.length > 0 && byGroup.length <= 20) {
        return { text: `📌 Grupo "${byGroup[0].group_name}" — ${personas(byGroup)} personas:`, table: guestTable(byGroup) };
      }
    }

    // ── Fallback ──────────────────────────────────────────────────────────
    return {
      text: `No entendí eso 🤔\n\nIntenta con:\n• Un nombre: "María García"\n• "confirmados" · "pendientes" · "sin silla"\n• "grupo [nombre]"\n• "resumen" · "alertas" · "¿qué falta?"\n• "ayuda" para ver todas las opciones`,
      chips: ['Resumen', 'Pendientes', 'Sin silla', 'Ayuda'],
    };
  }

  return { respond };
}

// ─────────────────────────────────────────────────────────────────────────────
// Suggestions
// ─────────────────────────────────────────────────────────────────────────────

const SUGGESTIONS = [
  { Icon: BarChart2,    label: 'Resumen',         q: 'resumen' },
  { Icon: CheckCircle2, label: 'Confirmados',      q: 'confirmados' },
  { Icon: Clock,        label: 'Pendientes',       q: 'pendientes' },
  { Icon: XCircle,      label: 'Declinaron',       q: 'declinaron' },
  { Icon: Armchair,     label: 'Sin silla',        q: 'sin silla' },
  { Icon: Users,        label: 'Grupos',           q: 'grupos' },
  { Icon: AlertTriangle,label: 'Alertas',          q: 'alertas' },
  { Icon: Zap,          label: '¿Qué falta?',      q: '¿qué falta?' },
  { Icon: Utensils,     label: 'Comida',           q: 'comida' },
  { Icon: GlassWater,   label: 'Bebidas',          q: 'bebidas' },
  { Icon: Cake,         label: 'Pastel',           q: 'pastel' },
  { Icon: Star,         label: 'Padrinos',         q: 'padrinos' },
];

// ─────────────────────────────────────────────────────────────────────────────
// Render helpers
// ─────────────────────────────────────────────────────────────────────────────

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="whitespace-pre-wrap leading-relaxed text-sm">
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**')
          ? <strong key={i} className="text-white font-semibold">{p.slice(2, -2)}</strong>
          : <span key={i} className="text-white/85">{p}</span>
      )}
    </p>
  );
}

function GuestCardEl({
  card,
  onAction,
}: {
  card: import('../../pages/admin/Bot').GuestCard_INTERNAL;
  onAction: (payload: string, label: string) => void;
}) {
  const g = card.guest;
  const statusColors: Record<string, string> = {
    confirmed: 'text-green-400 bg-green-500/10 border-green-500/20',
    attended:  'text-purple-400 bg-purple-500/10 border-purple-500/20',
    declined:  'text-red-400 bg-red-500/10 border-red-500/20',
    invited:   'text-blue-400 bg-blue-500/10 border-blue-500/20',
  };
  return (
    <div className="mt-2 rounded-xl bg-white/5 border border-white/10 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-white font-semibold text-sm">{g.name}</p>
          {g.group_name && <p className="text-white/40 text-xs">{g.group_name}</p>}
        </div>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusColors[g.status] || ''}`}>
          {g.status === 'confirmed' ? 'Confirmó' : g.status === 'attended' ? 'Asistió' : g.status === 'declined' ? 'Declinó' : 'Pendiente'}
        </span>
      </div>
      <div className="flex gap-1.5 mt-2 flex-wrap">
        {g.seat_number && (
          <span className="text-indigo-300 text-xs bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full">
            💺 {g.seat_number}
          </span>
        )}
        {g.plus_ones > 0 && (
          <span className="text-purple-300 text-xs bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-full">
            +{g.plus_ones} acompañante{g.plus_ones > 1 ? 's' : ''}
          </span>
        )}
        {g.is_godparent && (
          <span className="text-yellow-300 text-xs bg-yellow-500/10 border border-yellow-500/20 px-2 py-0.5 rounded-full">
            ⭐ Honor
          </span>
        )}
      </div>
      {card.actions && card.actions.length > 0 && (
        <div className="flex gap-2 mt-2.5">
          {card.actions.map(a => (
            <button
              key={a.label}
              onClick={() => onAction(a.payload, a.label)}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/8 border border-white/10 text-white/70 hover:text-white hover:bg-white/15 transition-all"
            >
              {a.icon === 'link' ? <Link2 size={11} /> : <Copy size={11} />}
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// We need to export the GuestCard type for the render helper above
export type { GuestCard as GuestCard_INTERNAL };

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function BotPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [typing, setTyping] = useState(false);
  const [guestCount, setGuestCount] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const botRef = useRef<ReturnType<typeof buildBot> | null>(null);
  const ctxRef = useRef<{ lastGuest: GuestWithRedemptions | null }>({ lastGuest: null });

  const loadData = useCallback(async () => {
    try {
      const ev = await fetchDefaultEvent();
      const [st, gs] = await Promise.all([
        getRedemptionStats(ev.id),
        fetchAllGuests(ev.id),
      ]);
      setGuestCount(gs.length);
      botRef.current = buildBot(ev, st, gs, ctxRef.current);
      return { ev, st, gs };
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      return null;
    }
  }, []);

  useEffect(() => {
    loadData().then(result => {
      setLoading(false);
      if (result) {
        const { ev, st, gs } = result;
        const p = gs.reduce((s: number, g: GuestWithRedemptions) => s + 1 + g.plus_ones, 0);
        setMessages([{
          id: '0', from: 'bot',
          text: `¡Hola! 👋 Datos listos — **${p} personas** en "${ev.title}"\n\n✅ ${st.confirmedRsvp} confirmados · ⏳ ${st.pendingRsvp} pendientes · ❌ ${st.declinedRsvp} declinaron\n\nEscribe un nombre, una pregunta, o toca una sugerencia.`,
          chips: ['Resumen', '¿Qué falta?', 'Alertas', 'Grupos'],
        }]);
      } else {
        setMessages([{ id: '0', from: 'bot', text: 'Error al cargar datos. Toca refrescar.', alert: 'warning' }]);
      }
    });
  }, [loadData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  async function handleRefresh() {
    setRefreshing(true);
    const result = await loadData();
    setRefreshing(false);
    if (result) {
      const { st } = result;
      addBotMsg(`Datos actualizados ✅\n✅ ${st.confirmedRsvp} confirmados · ⏳ ${st.pendingRsvp} pendientes · 🎉 ${st.checkedIn} check-ins`);
    }
  }

  function addBotMsg(text: string, extra?: Partial<Message>) {
    setMessages(prev => [...prev, { id: Date.now().toString(), from: 'bot', text, ...extra }]);
  }

  async function handleCopyAction(payload: string, label: string) {
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const el = document.createElement('textarea');
      el.value = payload;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
    addBotMsg(`✅ **${label}** copiado al portapapeles.`);
  }

  function sendMessage(text?: string) {
    const q = (text ?? input).trim();
    if (!q || typing) return;
    setInput('');
    setMessages(prev => [...prev, { id: Date.now().toString(), from: 'user', text: q }]);

    if (!botRef.current) {
      addBotMsg('Aún estoy cargando. Espera un momento.');
      return;
    }

    // Typing indicator delay
    setTyping(true);
    const delay = 300 + Math.random() * 400;
    setTimeout(() => {
      setTyping(false);
      const result = botRef.current!.respond(q);
      setMessages(prev => [...prev, { id: Date.now().toString(), from: 'bot', ...result }]);
    }, delay);
  }

  const alertStyles = {
    warning: 'border-l-2 border-yellow-400/50 bg-yellow-500/5',
    success: 'border-l-2 border-green-400/50 bg-green-500/5',
    info:    'border-l-2 border-blue-400/50 bg-blue-500/5',
  };

  return (
    <div className="animate-fade-in flex flex-col" style={{ minHeight: 'calc(100vh - 160px)' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-admin-accent/15 flex items-center justify-center relative">
            <Bot size={18} className="text-admin-accent" />
            {!loading && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 rounded-full border-2 border-[#0d1220]" />}
          </div>
          <div>
            <h1 className="text-white font-bold text-base leading-tight">Asistente</h1>
            <p className="text-white/40 text-xs leading-tight">
              {loading ? 'Cargando...' : `${guestCount} invitados · en línea`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {copied && (
            <span className="text-green-400 text-xs animate-fade-in">¡Copiado!</span>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-white/50 hover:text-white hover:bg-white/10 transition-all disabled:opacity-30"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Suggestions strip */}
      {!loading && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3" style={{ scrollbarWidth: 'none' }}>
          {SUGGESTIONS.map(s => (
            <button
              key={s.q}
              onClick={() => sendMessage(s.q)}
              className="flex-none flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white/55 hover:text-white hover:bg-white/10 active:scale-95 transition-all text-xs whitespace-nowrap"
            >
              <s.Icon size={12} className="flex-none text-admin-accent/70" />
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto pb-2">
        {messages.map(msg => (
          <div key={msg.id} className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={msg.from === 'user' ? 'max-w-[80%]' : 'w-full'}>
              {msg.from === 'bot' && (
                <div className="flex items-center gap-1.5 mb-1.5">
                  <div className="w-5 h-5 rounded-lg bg-admin-accent/20 flex items-center justify-center">
                    <Sparkles size={11} className="text-admin-accent" />
                  </div>
                  <span className="text-white/35 text-[10px] font-medium">Asistente</span>
                </div>
              )}

              <div className={`rounded-2xl px-4 py-3 ${
                msg.from === 'user'
                  ? 'bg-admin-accent text-white rounded-br-sm'
                  : `glass-dark rounded-bl-sm ${msg.alert ? alertStyles[msg.alert] : ''}`
              }`}>
                <RichText text={msg.text} />

                {/* Quick reply chips */}
                {msg.chips && msg.from === 'bot' && (
                  <div className="flex gap-1.5 flex-wrap mt-3 -mb-1">
                    {msg.chips.map(c => (
                      <button
                        key={c}
                        onClick={() => sendMessage(c)}
                        className="text-xs px-3 py-2 rounded-lg bg-admin-accent/15 text-admin-accent border border-admin-accent/20 hover:bg-admin-accent/25 active:scale-95 transition-all min-h-[36px]"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Guest cards */}
              {msg.cards && msg.cards.map((card, i) => (
                <GuestCardEl key={i} card={card as import('../../pages/admin/Bot').GuestCard_INTERNAL} onAction={handleCopyAction} />
              ))}

              {/* Table */}
              {msg.table && msg.table.rows.length > 0 && (
                <div className="mt-2 rounded-xl overflow-hidden border border-white/10 bg-white/[0.02]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-white/8 border-b border-white/10">
                          {msg.table.headers.map((h, i) => (
                            <th key={h} className={`font-semibold px-3 py-2 text-left whitespace-nowrap ${i === msg.table!.highlight ? 'text-admin-accent' : 'text-white/50'}`}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {msg.table.rows.map((row, i) => (
                          <tr key={i} className="hover:bg-white/5 transition-colors">
                            {row.map((cell, j) => (
                              <td key={j} className={`px-3 py-2 whitespace-nowrap max-w-[160px] truncate ${j === 0 ? 'text-white font-medium' : j === msg.table!.highlight ? 'text-admin-accent font-semibold' : 'text-white/65'}`}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-3 py-1.5 flex items-center justify-between border-t border-white/5">
                    <span className="text-white/25 text-[10px]">{msg.table.rows.length} resultado(s)</span>
                    {msg.table.rows.length > 5 && (
                      <span className="text-white/20 text-[10px]">desliza →</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {typing && (
          <div className="flex justify-start">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="w-5 h-5 rounded-lg bg-admin-accent/20 flex items-center justify-center">
                  <Sparkles size={11} className="text-admin-accent" />
                </div>
              </div>
              <div className="glass-dark rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="flex gap-2 mt-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/25 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !typing && sendMessage()}
            placeholder={loading ? 'Cargando datos...' : 'Nombre, pregunta o comando...'}
            disabled={loading}
            className="w-full pl-9 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-white/25 focus:outline-none focus:border-admin-accent/40 focus:bg-white/8 disabled:opacity-40 min-h-[44px] transition-all"
          />
        </div>
        <button
          onClick={() => sendMessage()}
          disabled={!input.trim() || loading || typing}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-admin-accent text-white disabled:opacity-30 disabled:bg-white/10 disabled:text-white/40 active:scale-95 transition-all"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}
