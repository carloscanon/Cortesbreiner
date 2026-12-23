'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import {
  CheckCircle2, Plus, Search, X, Send, Flame, Wrench, RefreshCw, Activity
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import BrainerHeroBanner, { useBrainer2 } from '@/components/BrainerHeroBanner';

export default function ServiceDeskPage() {
  const breiner2 = useBrainer2();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterAssignee, setFilterAssignee] = useState('all');
  const [onlyImportant, setOnlyImportant] = useState(false);

  // Drawer & Modal States
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({ title: '', description: '', priority: 'Media', category: 'Otro' });
  const [users, setUsers] = useState<any[]>([]);
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);

  const statuses = ['Nuevo', 'Asignado', 'En Curso', 'Resuelto', 'Cerrado'];
  const priorities = ['Crítica', 'Alta', 'Media', 'Baja'];

  useEffect(() => {
    fetchTickets();
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    const { data } = await supabase.from('profiles').select('id, full_name, role_id').order('full_name');
    if (data) setUsers(data.map((u: any) => ({ id: u.id, nombre: u.full_name || 'Usuario', role: u.role_id })));
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('service_desk_tickets')
        .select('*, reporter:reporter_id(full_name, role_id), assignee:assignee_id(full_name, role_id)')
        .order('created_at', { ascending: false });
      if (!error && data) setTickets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTicketDetails = async (ticketId: string) => {
    const { data } = await supabase
      .from('service_desk_comments')
      .select('*, author:author_id(full_name)')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });
    setComments(data || []);
  };

  const handleOpenTicket = (ticket: any) => {
    setSelectedTicket(ticket);
    setIsDrawerOpen(true);
    fetchTicketDetails(ticket.id);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.from('service_desk_tickets').insert([{
      title: newTicket.title,
      description: newTicket.description,
      priority: newTicket.priority,
      category: newTicket.category,
      reporter_id: user?.id,
      status: 'Nuevo'
    }]).select('*, reporter:reporter_id(full_name, role_id), assignee:assignee_id(full_name, role_id)');

    if (!error && data) {
      setTickets([data[0], ...tickets]);
      setIsCreateModalOpen(false);
      setNewTicket({ title: '', description: '', priority: 'Media', category: 'Otro' });
    }
  };

  const handleUpdateStatus = async (ticketId: string, newStatus: string) => {
    await supabase.from('service_desk_tickets').update({ status: newStatus }).eq('id', ticketId);
    await supabase.from('service_desk_comments').insert([{
      ticket_id: ticketId,
      author_id: user?.id,
      content: `Cambió el estado a: ${newStatus}`,
      is_system_note: true
    }]);

    fetchTickets();
    if (selectedTicket?.id === ticketId) {
      setSelectedTicket((prev: any) => prev ? { ...prev, status: newStatus } : prev);
      fetchTicketDetails(ticketId);
    }
  };

  const handleBulkStatusUpdate = async (newStatus: 'Resuelto' | 'Cerrado') => {
    if (selectedTicketIds.length === 0) return;
    if (!confirm(`¿Confirmas cambiar ${selectedTicketIds.length} requerimientos seleccionados a estado "${newStatus}"?`)) return;

    setBulkUpdating(true);
    try {
      for (let i = 0; i < selectedTicketIds.length; i += 100) {
        const chunk = selectedTicketIds.slice(i, i + 100);
        await supabase.from('service_desk_tickets').update({ status: newStatus }).in('id', chunk);
      }
      setSelectedTicketIds([]);
      await fetchTickets();
    } catch (err: any) {
      alert('Error al actualizar en lote: ' + err.message);
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleUpdateAssignee = async (ticketId: string, assigneeId: string) => {
    const targetId = assigneeId === '' ? null : assigneeId;
    const nextStatus = targetId ? 'Asignado' : 'Nuevo';
    await supabase
      .from('service_desk_tickets')
      .update({ assignee_id: targetId, status: nextStatus })
      .eq('id', ticketId);

    const assignedUser = users.find(u => u.id === targetId);
    const assignText = assignedUser ? `Ticket asignado a: ${assignedUser.nombre}` : 'Ticket desasignado';
    await supabase.from('service_desk_comments').insert([{
      ticket_id: ticketId,
      author_id: user?.id,
      content: assignText,
      is_system_note: true
    }]);

    fetchTickets();
    if (selectedTicket?.id === ticketId) {
      setSelectedTicket((prev: any) =>
        prev ? { ...prev, assignee_id: targetId, status: nextStatus, assignee: assignedUser ? { full_name: assignedUser.nombre } : null } : prev
      );
      fetchTicketDetails(ticketId);
    }
  };

  const handleAddComment = async (markResolved = false) => {
    if (!selectedTicket || !newComment.trim()) return;
    const contentToSave = markResolved ? `✅ SOLUCIÓN: ${newComment.trim()}` : newComment.trim();

    await supabase.from('service_desk_comments').insert([{
      ticket_id: selectedTicket.id,
      author_id: user?.id,
      content: contentToSave,
      is_system_note: false
    }]);

    if (markResolved) {
      await handleUpdateStatus(selectedTicket.id, 'Resuelto');
    } else {
      fetchTicketDetails(selectedTicket.id);
    }
    setNewComment('');
  };

  const filteredTickets = useMemo(() => {
    return tickets.filter(t => {
      if (onlyImportant && t.priority !== 'Alta' && t.priority !== 'Crítica') return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
      if (filterAssignee === 'unassigned' && t.assignee_id) return false;
      if (filterAssignee !== 'all' && filterAssignee !== 'unassigned' && t.assignee_id !== filterAssignee) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          (t.title || '').toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.category || '').toLowerCase().includes(q) ||
          (t.reporter?.full_name || '').toLowerCase().includes(q) ||
          (t.assignee?.full_name || '').toLowerCase().includes(q) ||
          String(t.id || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [tickets, onlyImportant, filterStatus, filterPriority, filterAssignee, searchQuery]);

  const metrics = useMemo(() => {
    const total = tickets.length;
    const nuevos = tickets.filter(t => t.status === 'Nuevo').length;
    const importantes = tickets.filter(t => (t.priority === 'Alta' || t.priority === 'Crítica') && t.status !== 'Resuelto' && t.status !== 'Cerrado').length;
    const enCurso = tickets.filter(t => t.status === 'Asignado' || t.status === 'En Curso').length;
    const resueltos = tickets.filter(t => t.status === 'Resuelto' || t.status === 'Cerrado').length;
    return { total, nuevos, importantes, enCurso, resueltos };
  }, [tickets]);

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'Crítica':
        return { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5', label: '🔥 Crítica' };
      case 'Alta':
        return { bg: '#ffedd5', color: '#9a3412', border: '#fdba74', label: '⚠️ Alta' };
      case 'Media':
        return { bg: '#fef9c3', color: '#854d0e', border: '#fde047', label: 'Media' };
      default:
        return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', label: 'Baja' };
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Nuevo':
        return { bg: '#dbeafe', color: '#1e40af' };
      case 'Asignado':
        return { bg: '#e0e7ff', color: '#3730a3' };
      case 'En Curso':
        return { bg: '#fef3c7', color: '#92400e' };
      case 'Resuelto':
        return { bg: '#dcfce7', color: '#166534' };
      case 'Cerrado':
        return { bg: '#f1f5f9', color: '#475569' };
      default:
        return { bg: '#f1f5f9', color: '#475569' };
    }
  };

  return (
    <div style={{ padding: '1.5rem 2rem', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* HEADER GLPI MODERNO */}
      {breiner2 ? (
        <BrainerHeroBanner
          title="Mesa de Servicio y Atención de Casos"
          subtitle="Gestión centralizada de incidencias, asignación de responsables y seguimiento de soluciones"
          icon={<Activity size={28} />}
          actions={
            <div style={{ display: 'flex', gap: '0.65rem' }}>
              <button
                onClick={fetchTickets}
                disabled={loading}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.45rem',
                  padding: '0.52rem 1rem', borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.16)',
                  color: 'white', fontWeight: '700', fontSize: '0.8rem', cursor: 'pointer'
                }}
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Actualizar
              </button>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.45rem',
                  padding: '0.52rem 1.05rem', borderRadius: '10px',
                  border: 'none', backgroundColor: 'white',
                  color: '#80082E', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer'
                }}
              >
                <Plus size={16} /> Nuevo Caso
              </button>
            </div>
          }
        />
      ) : (
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        padding: '1.5rem 2rem',
        borderRadius: '20px',
        color: 'white',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '14px',
            backgroundColor: 'rgba(56, 189, 248, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#38bdf8'
          }}>
            <Activity size={26} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900' }}>Mesa de Servicio y Atención de Casos</h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#94a3b8' }}>
              Gestión centralizada de incidencias, asignación de responsables y seguimiento de soluciones.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            onClick={fetchTickets}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.6rem 1rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.2)',
              backgroundColor: 'rgba(255,255,255,0.08)', color: 'white', fontWeight: '700', cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Actualizar
          </button>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.6rem 1.15rem', borderRadius: '10px', border: 'none',
              backgroundColor: '#2563eb', color: 'white', fontWeight: '800', cursor: 'pointer'
            }}
          >
            <Plus size={16} /> Nuevo Caso
          </button>
        </div>
      </div>
      )}

      {/* KPI CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b' }}>TOTAL CASOS</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#0f172a' }}>{metrics.total}</div>
        </div>
        <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#1e40af' }}>NUEVOS / SIN ASIGNAR</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#1d4ed8' }}>{metrics.nuevos}</div>
        </div>
        <div
          onClick={() => setOnlyImportant(!onlyImportant)}
          className="card"
          style={{
            padding: '1rem 1.25rem', borderRadius: '14px', cursor: 'pointer',
            border: onlyImportant ? '2px solid #dc2626' : '1px solid #fecaca',
            backgroundColor: '#fef2f2'
          }}
        >
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#991b1b' }}>🔥 IMPORTANTES ACTIVOS</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#dc2626' }}>{metrics.importantes}</div>
        </div>
        <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #fde68a', backgroundColor: '#fffbeb' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#92400e' }}>EN GESTIÓN / CURSO</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#d97706' }}>{metrics.enCurso}</div>
        </div>
        <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '14px', border: '1px solid #bbf7d0', backgroundColor: '#f0fdf4' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#166534' }}>RESUELTOS / CERRADOS</span>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#16a34a' }}>{metrics.resueltos}</div>
        </div>
      </div>

      {/* BARRA DE FILTROS GLPI */}
      <div className="card" style={{ padding: '1rem 1.25rem', borderRadius: '16px', border: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Buscar por asunto, descripción, solicitante o responsable..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ width: '100%', padding: '0.55rem 0.85rem 0.55rem 2.2rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.84rem' }}
          />
        </div>

        <button
          onClick={() => setOnlyImportant(!onlyImportant)}
          style={{
            padding: '0.55rem 0.95rem',
            borderRadius: '10px',
            border: '1.5px solid',
            borderColor: onlyImportant ? '#dc2626' : '#cbd5e1',
            backgroundColor: onlyImportant ? '#dc2626' : 'white',
            color: onlyImportant ? 'white' : '#334155',
            fontWeight: '800',
            fontSize: '0.82rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem'
          }}
        >
          <Flame size={15} /> Solo Importantes
        </button>

        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white', fontWeight: '700' }}>
          <option value="all">Estado: Todos</option>
          {statuses.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)} style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white', fontWeight: '700' }}>
          <option value="all">Prioridad: Todas</option>
          {priorities.map(p => <option key={p} value={p}>{p}</option>)}
        </select>

        <select value={filterAssignee} onChange={e => setFilterAssignee(e.target.value)} style={{ padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', backgroundColor: 'white', fontWeight: '700' }}>
          <option value="all">Asignado a: Todos</option>
          <option value="unassigned">Sin asignar</option>
          {users.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </select>
      </div>

      {/* BARRA DE ACCIONES MASIVAS */}
      {selectedTicketIds.length > 0 && (
        <div style={{
          padding: '0.85rem 1.25rem',
          borderRadius: '14px',
          backgroundColor: '#eff6ff',
          border: '1.5px solid #93c5fd',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem'
        }}>
          <span style={{ fontSize: '0.85rem', fontWeight: '800', color: '#1e3a8a' }}>
            ✓ {selectedTicketIds.length} requerimientos seleccionados
          </span>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              disabled={bulkUpdating}
              onClick={() => handleBulkStatusUpdate('Resuelto')}
              style={{
                padding: '0.5rem 1rem', borderRadius: '10px', border: 'none',
                backgroundColor: '#16a34a', color: 'white', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer'
              }}
            >
              ✓ Marcar como Solucionado
            </button>
            <button
              disabled={bulkUpdating}
              onClick={() => handleBulkStatusUpdate('Cerrado')}
              style={{
                padding: '0.5rem 1rem', borderRadius: '10px', border: 'none',
                backgroundColor: '#475569', color: 'white', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer'
              }}
            >
              🔒 Marcar como Cerrado
            </button>
            <button
              onClick={() => setSelectedTicketIds([])}
              style={{
                padding: '0.5rem 0.85rem', borderRadius: '10px', border: '1px solid #cbd5e1',
                backgroundColor: 'white', color: '#475569', fontWeight: '700', fontSize: '0.8rem', cursor: 'pointer'
              }}
            >
              Limpiar selección
            </button>
          </div>
        </div>
      )}

      {/* TABLA DE TICKETS ESTILO GLPI */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: '16px', border: '1.5px solid #e2e8f0' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.83rem' }}>
            <thead style={{ backgroundColor: '#f1f5f9', borderBottom: '1.5px solid #e2e8f0' }}>
              <tr>
                <th style={{ padding: '0.85rem 0.75rem', width: '40px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={filteredTickets.length > 0 && filteredTickets.every(t => selectedTicketIds.includes(t.id))}
                    onChange={e => {
                      if (e.target.checked) {
                        setSelectedTicketIds(filteredTickets.map(t => t.id));
                      } else {
                        setSelectedTicketIds([]);
                      }
                    }}
                  />
                </th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>ID</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Asunto & Categoría</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Prioridad</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Estado</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Solicitante</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Asignar Responsable</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569' }}>Fecha Creación</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'center' }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                    {loading ? 'Cargando mesa de servicio...' : 'No hay casos que coincidan con los filtros actuales.'}
                  </td>
                </tr>
              ) : (
                filteredTickets.map(ticket => {
                  const pBadge = getPriorityBadge(ticket.priority);
                  const sBadge = getStatusBadge(ticket.status);
                  return (
                    <tr
                      key={ticket.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: selectedTicketIds.includes(ticket.id)
                          ? '#eff6ff'
                          : (ticket.priority === 'Crítica' || ticket.priority === 'Alta') && ticket.status !== 'Resuelto' && ticket.status !== 'Cerrado'
                            ? '#fffaf9'
                            : 'white'
                      }}
                    >
                      <td style={{ padding: '0.85rem 0.75rem', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={selectedTicketIds.includes(ticket.id)}
                          onChange={e => {
                            if (e.target.checked) {
                              setSelectedTicketIds(prev => [...prev, ticket.id]);
                            } else {
                              setSelectedTicketIds(prev => prev.filter(id => id !== ticket.id));
                            }
                          }}
                        />
                      </td>
                      <td style={{ padding: '0.85rem 1rem', fontFamily: 'monospace', fontWeight: '800', color: '#64748b' }}>
                        #{String(ticket.id).slice(0, 6).toUpperCase()}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', maxWidth: '300px' }}>
                        <div style={{ fontWeight: '800', color: '#0f172a', marginBottom: '0.15rem' }}>{ticket.title}</div>
                        <span style={{ fontSize: '0.72rem', color: '#64748b', backgroundColor: '#f1f5f9', padding: '0.1rem 0.45rem', borderRadius: '4px', fontWeight: '700' }}>
                          {ticket.category || 'General'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem', borderRadius: '6px', fontSize: '0.74rem', fontWeight: '800',
                          backgroundColor: pBadge.bg, color: pBadge.color, border: `1px solid ${pBadge.border}`
                        }}>
                          {pBadge.label}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem', borderRadius: '6px', fontSize: '0.74rem', fontWeight: '800',
                          backgroundColor: sBadge.bg, color: sBadge.color
                        }}>
                          {ticket.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#334155', fontWeight: '600' }}>
                        {ticket.reporter?.full_name || 'Usuario'}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <select
                          value={ticket.assignee_id || ''}
                          onChange={e => handleUpdateAssignee(ticket.id, e.target.value)}
                          style={{
                            padding: '0.35rem 0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1',
                            fontSize: '0.78rem', fontWeight: '700', backgroundColor: ticket.assignee_id ? '#f8fafc' : '#fffbeb',
                            color: '#0f172a', maxWidth: '170px'
                          }}
                        >
                          <option value="">-- Sin asignar --</option>
                          {users.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                        </select>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#64748b', fontSize: '0.78rem' }}>
                        {ticket.created_at ? new Date(ticket.created_at).toLocaleString('es-CO') : '—'}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                        <button
                          onClick={() => handleOpenTicket(ticket)}
                          style={{
                            padding: '0.4rem 0.75rem', borderRadius: '8px', border: 'none',
                            backgroundColor: '#0f172a', color: 'white', fontWeight: '800',
                            fontSize: '0.76rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem'
                          }}
                        >
                          <Wrench size={13} /> Gestionar
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DRAWER / PANEL DE SOLUCIÓN DE TICKET */}
      {isDrawerOpen && selectedTicket && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(3px)', zIndex: 9999, display: 'flex', justifyContent: 'flex-end'
        }}>
          <div style={{
            width: '100%', maxWidth: '540px', backgroundColor: 'white', height: '100%',
            display: 'flex', flexDirection: 'column', boxShadow: '-10px 0 30px rgba(0,0,0,0.2)'
          }}>
            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.72rem', color: '#38bdf8', fontFamily: 'monospace', fontWeight: '800' }}>
                  CASO #{String(selectedTicket.id).slice(0, 6).toUpperCase()}
                </span>
                <h3 style={{ margin: '0.2rem 0 0', fontSize: '1.05rem', fontWeight: '900' }}>{selectedTicket.title}</h3>
              </div>
              <button onClick={() => setIsDrawerOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={22} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '0.84rem', color: '#334155' }}>
                <strong>Descripción del caso:</strong>
                <p style={{ margin: '0.4rem 0 0', whiteSpace: 'pre-wrap' }}>{selectedTicket.description || 'Sin descripción adicional.'}</p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.3rem' }}>ESTADO ACTUAL</label>
                  <select
                    value={selectedTicket.status}
                    onChange={e => handleUpdateStatus(selectedTicket.id, e.target.value)}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontWeight: '800', fontSize: '0.84rem' }}
                  >
                    {statuses.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '800', color: '#64748b', marginBottom: '0.3rem' }}>RESPONSABLE ASIGNADO</label>
                  <select
                    value={selectedTicket.assignee_id || ''}
                    onChange={e => handleUpdateAssignee(selectedTicket.id, e.target.value)}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontWeight: '800', fontSize: '0.84rem' }}
                  >
                    <option value="">-- Sin asignar --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', fontWeight: '900', color: '#0f172a' }}>Bitácora y Soluciones</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {comments.length === 0 ? (
                    <p style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Aún no hay comentarios ni soluciones registradas.</p>
                  ) : (
                    comments.map(c => (
                      <div key={c.id} style={{
                        padding: '0.7rem 0.9rem', borderRadius: '10px',
                        backgroundColor: c.is_system_note ? '#f1f5f9' : '#eff6ff',
                        border: '1px solid', borderColor: c.is_system_note ? '#e2e8f0' : '#bfdbfe',
                        fontSize: '0.8rem'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem', fontSize: '0.72rem', color: '#64748b' }}>
                          <strong>{c.author?.full_name || 'Sistema'}</strong>
                          <span>{c.created_at ? new Date(c.created_at).toLocaleString('es-CO') : ''}</span>
                        </div>
                        <div style={{ color: '#0f172a' }}>{c.content}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <textarea
                rows={3}
                placeholder="Escribe una nota de seguimiento o la solución definitiva del caso..."
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.84rem', resize: 'none' }}
              />
              <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => handleAddComment(false)}
                  disabled={!newComment.trim()}
                  style={{
                    padding: '0.55rem 1rem', borderRadius: '10px', border: '1px solid #cbd5e1',
                    backgroundColor: 'white', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer'
                  }}
                >
                  <Send size={13} style={{ marginRight: '0.3rem', display: 'inline' }} /> Comentar
                </button>
                <button
                  onClick={() => handleAddComment(true)}
                  disabled={!newComment.trim()}
                  style={{
                    padding: '0.55rem 1.1rem', borderRadius: '10px', border: 'none',
                    backgroundColor: '#16a34a', color: 'white', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer'
                  }}
                >
                  <CheckCircle2 size={14} style={{ marginRight: '0.3rem', display: 'inline' }} /> Dar Solución y Resolver
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NUEVO CASO */}
      {isCreateModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.7)',
          backdropFilter: 'blur(3px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div style={{ backgroundColor: 'white', borderRadius: '20px', maxWidth: '500px', width: '100%', overflow: 'hidden' }}>
            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>Registrar Nuevo Caso</h3>
              <button onClick={() => setIsCreateModalOpen(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.3rem' }}>Asunto / Título</label>
                <input required value={newTicket.title} onChange={e => setNewTicket({ ...newTicket, title: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '10px', border: '1.5px solid #cbd5e1' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.3rem' }}>Prioridad</label>
                  <select value={newTicket.priority} onChange={e => setNewTicket({ ...newTicket, priority: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '10px', border: '1.5px solid #cbd5e1' }}>
                    {priorities.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.3rem' }}>Categoría</label>
                  <select value={newTicket.category} onChange={e => setNewTicket({ ...newTicket, category: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '10px', border: '1.5px solid #cbd5e1' }}>
                    <option value="Inventario">Inventario</option>
                    <option value="POS">POS / Ventas</option>
                    <option value="Producción">Producción</option>
                    <option value="Calidad">Calidad</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', marginBottom: '0.3rem' }}>Descripción</label>
                <textarea rows={4} required value={newTicket.description} onChange={e => setNewTicket({ ...newTicket, description: e.target.value })} style={{ width: '100%', padding: '0.6rem', borderRadius: '10px', border: '1.5px solid #cbd5e1' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setIsCreateModalOpen(false)} style={{ padding: '0.6rem 1.1rem', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: 'white', fontWeight: '700' }}>Cancelar</button>
                <button type="submit" style={{ padding: '0.6rem 1.25rem', borderRadius: '10px', border: 'none', backgroundColor: '#2563eb', color: 'white', fontWeight: '800' }}>Crear Caso</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
