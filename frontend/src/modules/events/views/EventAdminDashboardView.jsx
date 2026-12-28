import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../../../shared/auth/AuthContext';
import { eventsApi } from '../services/eventsApi';
import SharedEventCalendar, { EVENT_CATEGORIES } from '../components/SharedEventCalendar';
import Pagination from '../../../components/Pagination/Pagination';
import WingFilter from '../../../components/WingFilter/WingFilter';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import { formatDateIST, formatDateTimeIST, getTodayISTIso } from '../../../shared/utils/dateTime';
import './CampAdminDashboardView.css';

const EVENT_PAGE_SIZE = 10;

function getCategoryLabel(key) {
  return EVENT_CATEGORIES.find((c) => c.key === key)?.label || key || 'Event';
}

function toLocalDateTimeInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toCatalogIsoDate(entry) {
  const year = entry?.year || new Date().getFullYear();
  const mm = String(entry?.month || 1).padStart(2, '0');
  const dd = String(entry?.day || 1).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function formatCatalogDateDisplay(entry) {
  const dd = String(entry?.day || 1).padStart(2, '0');
  const mm = String(entry?.month || 1).padStart(2, '0');
  return entry?.repeatYearly ? `${dd}-${mm} (Yearly)` : `${dd}-${mm}-${entry?.year}`;
}

function renderInlineBold(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} style={{ color: '#0f172a', fontWeight: 700 }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function renderAiDocument(text) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let bullets = [];
  const flushBullets = (keyBase) => {
    if (bullets.length > 0) {
      blocks.push(
        <ul key={`ul-${keyBase}`} style={{ margin: '4px 0 12px', paddingLeft: 18, lineHeight: 1.6, fontSize: '0.89rem', color: '#1e293b' }}>
          {bullets.map((b, bi) => (
            <li key={bi} style={{ marginBottom: 4 }}>{renderInlineBold(b)}</li>
          ))}
        </ul>
      );
      bullets = [];
    }
  };
  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }
    if (line.startsWith('• ') || line.startsWith('- ')) {
      bullets.push(line.slice(2));
      return;
    }
    flushBullets(idx);
    const isHeading =
      line.startsWith('**') &&
      line.endsWith('**') &&
      line.indexOf('**', 2) === line.length - 2;
    if (isHeading) {
      blocks.push(
        <h4 key={`h-${idx}`} style={{ margin: '12px 0 4px', fontSize: '0.89rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
          {line.slice(2, -2)}
        </h4>
      );
    } else {
      blocks.push(
        <p key={`p-${idx}`} style={{ margin: '0 0 8px', fontSize: '0.89rem', lineHeight: 1.62, color: '#1e293b' }}>
          {renderInlineBold(line)}
        </p>
      );
    }
  });
  flushBullets('end');
  return blocks;
}

const PROMPT_CHIPS = [
  { id: 'ideation_sports', type: 'ideation', label: '⚡ Suggest Competitions & Sports (Job 1)' },
  { id: 'timeline_schedule', type: 'timeline', label: '📋 Generate Minute-by-Minute Schedule (Job 2)' },
  { id: 'duties_roster', type: 'duties', label: '🎯 Propose Squad Duty Roles (Job 2)' },
  { id: 'dress_turnout', type: 'duties', label: '📝 Turnout, Dress Code & Kit Instructions' },
];

export default function EventAdminDashboardView({ onBanner = () => {} }) {
  const { isLeadAdmin, isCTO } = useAuth();
  const canDeleteEvents = isLeadAdmin || isCTO;
  const [activeTab, setActiveTab] = useState('calendar'); // 'calendar' | 'ai_studio' | 'squad_roster' | 'dossier' | 'settings'
  const [calendarItems, setCalendarItems] = useState([]);
  const [catalogItems, setCatalogItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Event Settings modal states
  const [catalogModal, setCatalogModal] = useState(null); // null | { mode: 'add' | 'edit', item? }
  const [catalogForm, setCatalogForm] = useState({
    title: '',
    category: 'CEREMONIAL',
    date: getTodayISTIso(),
    repeatYearly: true,
    description: '',
  });
  const [catalogSaving, setCatalogSaving] = useState(false);
  const [catalogDeleteTarget, setCatalogDeleteTarget] = useState(null);
  const [catalogDeleting, setCatalogDeleting] = useState(false);

  const catalogOptions = useMemo(
    () =>
      catalogItems.map((entry) => ({
        key: entry.key || entry._id,
        name: entry.title,
        category: entry.category,
        defaultDate: toCatalogIsoDate(entry),
        desc: entry.description || '',
      })),
    [catalogItems]
  );

  // Selected event for squad roster or editing
  const [selectedEventId, setSelectedEventId] = useState('');

  // Tab 3 Dynamic Roles, Filter & Roll Call State
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL');
  const [squadWingFilter, setSquadWingFilter] = useState('ALL');
  const [squadPage, setSquadPage] = useState(1);
  const [showAddRole, setShowAddRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleStrength, setNewRoleStrength] = useState(10);
  const [reportingTimeInput, setReportingTimeInput] = useState('');
  const [votingDeadlineInput, setVotingDeadlineInput] = useState('');
  const [updatingVoting, setUpdatingVoting] = useState(false);

  // Finish Event / Edit Highlights modal state
  const [finishModal, setFinishModal] = useState(null); // null | { mode: 'finish' | 'edit', event }
  const [finishForm, setFinishForm] = useState({ recognition: '', summary: '', momentsLink: '', photos: [] });
  const [finishPhotoUploading, setFinishPhotoUploading] = useState(false);
  const [finishSaving, setFinishSaving] = useState(false);

  // Past Events state
  const [pastYearFilter, setPastYearFilter] = useState('ALL');
  const [pastCategoryFilter, setPastCategoryFilter] = useState('ALL');
  const [pastPage, setPastPage] = useState(1);
  const [viewEventModal, setViewEventModal] = useState(null);
  const [deleteEventTarget, setDeleteEventTarget] = useState(null);
  const [deleteYearTarget, setDeleteYearTarget] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(false);

  // AI Strategy Studio State
  const [selectedEventKey, setSelectedEventKey] = useState('NCC_DAY');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [customPrompt, setCustomPrompt] = useState('');

  // Sarthi AI slide-over drawer state (in-memory only, zero DB storage)
  const [sarthiDrawerOpen, setSarthiDrawerOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const chatScrollRef = useRef(null);

  // Event Form State (Draft & Notice)
  const [eventForm, setEventForm] = useState({
    title: 'NCC Day Annual Celebration & Platoon Competitions',
    eventType: 'TRAINING_SPORTS',
    date: getTodayISTIso(),
    reportingTime: '06:45 AM',
    venue: 'Netaji Subhash Ground, Assam University Silchar',
    dressCode: 'Uniform No. 1 (Khaki Drill + Beret with Red Hackle + Polished DM Boots) / PT Tracksuit for Sports',
    kitInstructions: 'Water bottle, polished belt & lineyard, crisp uniform turnout, trimmed haircut.',
    refreshmentsPlan: 'Breakfast: Boiled eggs/banana, juice pack & sandwich; Unit Bada Khana.',
    agenda: [
      '06:45 hrs - Assembly & Turnout Inspection',
      '07:30 hrs - Guard of Honour & National Salute',
      '08:45 hrs - Inter-Section Drill Competition (DST)',
      '10:15 hrs - Military Quiz & Weapon Stripping',
      '11:15 hrs - Tug of War & Volleyball Matches',
      '12:30 hrs - Prize Distribution & CTO Sir Address',
    ],
    availableRoles: [
      'Contingent Drill Squad',
      'Guard of Honour Sentry',
      'Flag Pilot Escort',
      'Tug of War Team',
      'Volleyball Team',
      'Military Quiz & Debate',
      'First Aid Station',
      'Media & Photography',
      'Refreshment In-charge',
    ],
  });
  const [savingDraft, setSavingDraft] = useState(false);

  // Data Loading
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, eventsRes, catalogRes] = await Promise.all([
        eventsApi.getCalendar(),
        eventsApi.getInstitutionalEvents({ status: 'all' }),
        eventsApi.getEventCatalog().catch(() => ({ data: [] })),
      ]);
      setCalendarItems(calRes.data || []);
      setCatalogItems(Array.isArray(catalogRes?.data) ? catalogRes.data : []);
      const eventList = eventsRes.data || [];
      setEvents(eventList);
      // Don't auto-select — let admin choose from "-- Select Active Event --"
    } catch (err) {
      console.error('Failed to load event operations data:', err);
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [onBanner, selectedEventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // AI Planning Handler
  const handleRunAI = async (promptType) => {
    setAiLoading(true);
    try {
      const currentEvt = catalogOptions.find((e) => e.key === selectedEventKey);
      const res = await eventsApi.generateAIEventPlan({
        eventKey: selectedEventKey,
        eventName: currentEvt?.name || selectedEventKey,
        promptType,
        customPrompt,
      });
      setAiResult(res);
      onBanner('success', `Sarthi AI strategy generated for ${currentEvt?.name || 'Event'}!`);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Convert AI Plan to Official Form Draft
  const handleApplyAIToDraft = (planToApply) => {
    const plan = planToApply || aiResult;
    if (!plan) return;
    const currentEvt = catalogOptions.find((e) => e.key === selectedEventKey);

    setEventForm((prev) => ({
      ...prev,
      title: plan.eventTitle || prev.title,
      eventType: currentEvt?.category || prev.eventType,
      agenda: plan.schedule || plan.timeline || plan.recommendations?.competitions || prev.agenda,
      availableRoles: plan.dutyAppointments || prev.availableRoles,
      dressCode: plan.dressCode || prev.dressCode,
      kitInstructions: plan.kitInstructions || prev.kitInstructions,
      refreshmentsPlan: plan.refreshmentsPlan || prev.refreshmentsPlan,
    }));
    onBanner('success', 'Plan applied to Publish Event form.');
  };

  // Initialize or Clear Sarthi AI chat for the selected event
  const initChatForEvent = useCallback((eventKey, showToast = false) => {
    const evt =
      catalogOptions.find((e) => e.key === eventKey) ||
      catalogOptions[0] || { key: 'CUSTOM', name: 'NCC Event', category: 'CEREMONIAL' };
    setAiLoading(false);
    setChatInput('');
    setCustomPrompt('');
    setAiResult(null);
    setChatMessages([
      {
        id: 'msg-init-' + Date.now(),
        sender: 'ai',
        text: `Ready to help plan **${evt.name}**. Pick a quick task below or type your own question.`,
        options: [
          { label: 'Activities', action: 'ideation' },
          { label: 'Squad Roles', action: 'duties' },
          { label: 'Timeline', action: 'timeline' },
          { label: 'Dress & Kit', action: 'turnout' },
        ],
      },
    ]);
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = 0;
    }
    if (showToast) {
      onBanner('info', 'Chat cleared.');
    }
  }, [onBanner, catalogOptions]);

  useEffect(() => {
    initChatForEvent(selectedEventKey);
  }, [selectedEventKey, initChatForEvent]);

  // Auto-scroll chat deck
  useEffect(() => {
    if (chatScrollRef.current) {
      if (chatMessages.length <= 1) {
        chatScrollRef.current.scrollTop = 0;
      } else {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }
  }, [chatMessages, aiLoading]);

  // Handle Event selection from dropdown
  const handleSelectEventForPlanning = (key) => {
    setSelectedEventKey(key);
    const evt = catalogOptions.find((e) => e.key === key);
    if (evt) {
      setEventForm((prev) => ({
        ...prev,
        title: evt.name,
        eventType: evt.category,
        ...(evt.defaultDate ? { date: evt.defaultDate } : {}),
      }));
    }
  };

  // Event Settings CRUD handlers
  const openAddCatalogModal = (defaultCategory = 'CEREMONIAL') => {
    setCatalogForm({
      title: '',
      category: defaultCategory,
      date: getTodayISTIso(),
      repeatYearly: true,
      description: '',
    });
    setCatalogModal({ mode: 'add' });
  };

  const openEditCatalogModal = (item) => {
    setCatalogForm({
      title: item.title || '',
      category: item.category || 'CEREMONIAL',
      date: toCatalogIsoDate(item),
      repeatYearly: Boolean(item.repeatYearly),
      description: item.description || '',
    });
    setCatalogModal({ mode: 'edit', item });
  };

  const handleSaveCatalogItem = async (e) => {
    e.preventDefault();
    if (!catalogForm.title.trim() || !catalogForm.date) {
      onBanner('error', 'Event title and date are required.');
      return;
    }
    setCatalogSaving(true);
    try {
      if (catalogModal?.mode === 'edit' && catalogModal.item?._id) {
        const res = await eventsApi.updateEventCatalogItem(catalogModal.item._id, catalogForm);
        const updated = res.data;
        setCatalogItems((prev) =>
          prev
            .map((entry) => (entry._id === updated._id ? updated : entry))
            .sort((a, b) => a.month - b.month || a.day - b.day || a.title.localeCompare(b.title))
        );
        onBanner('success', 'Event updated in Event Calendar.');
      } else {
        const res = await eventsApi.createEventCatalogItem(catalogForm);
        const created = res.data;
        setCatalogItems((prev) =>
          [...prev, created].sort((a, b) => a.month - b.month || a.day - b.day || a.title.localeCompare(b.title))
        );
        onBanner('success', 'Event added to Event Calendar.');
      }
      setCatalogModal(null);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setCatalogSaving(false);
    }
  };

  const handleConfirmDeleteCatalog = async () => {
    if (!catalogDeleteTarget?._id) return;
    setCatalogDeleting(true);
    try {
      await eventsApi.deleteEventCatalogItem(catalogDeleteTarget._id);
      setCatalogItems((prev) => prev.filter((entry) => entry._id !== catalogDeleteTarget._id));
      onBanner('success', `Removed "${catalogDeleteTarget.title}" from Event Calendar.`);
      setCatalogDeleteTarget(null);
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setCatalogDeleting(false);
    }
  };

  // Handle AI Chat Option Selection
  const handleChatOptionClick = async (opt) => {
    if (opt.action === 'apply') {
      handleApplyAIToDraft(opt.payload);
      setSarthiDrawerOpen(false);
      return;
    }

    // Add Admin's selected option as a chat message
    const userMsg = {
      id: 'user-' + Date.now(),
      sender: 'admin',
      text: opt.label,
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setAiLoading(true);

    try {
      const currentEvt = catalogOptions.find((e) => e.key === selectedEventKey);
      const promptType = opt.action === 'turnout' ? 'duties' : opt.action;
      const res = await eventsApi.generateAIEventPlan({
        eventKey: selectedEventKey,
        eventName: currentEvt?.name || selectedEventKey,
        promptType,
      });

      setAiResult(res);

      let replyText = '';
      if (opt.action === 'ideation') {
        const comps = res.recommendations?.competitions || [];
        const ideas = res.recommendations?.innovativeIdeasThisYear || [];
        replyText = `**Suggested Activities & Competitions**\n${comps.map((c) => `• ${c}`).join('\n')}\n\n**Fresh Engagement Ideas**\n${ideas.map((i) => `• ${i}`).join('\n')}\n\n**Estimated Strength:** ${res.recommendations?.estimatedCadetStrength || '50–70 Cadets'}`;
      } else if (opt.action === 'duties') {
        const duties = res.dutyAppointments || [];
        replyText = `**Squad Roles & Workload**\n${duties.map((d) => `• ${d}`).join('\n')}\n\n**Dress Code:** ${res.dressCode || 'Standard'}\n**Kit Required:** ${res.kitInstructions || 'Standard'}`;
      } else if (opt.action === 'timeline') {
        const sched = res.schedule || [];
        replyText = `**Event Timeline**\n${sched.map((s) => `• ${s}`).join('\n')}\n\n**Backup Plan:** ${res.contingencyPlan || 'Indoor venue fallback if weather shifts.'}`;
      } else {
        replyText = `**Dress & Kit**\n\n**Dress Code:** ${res.dressCode || 'Uniform No. 1'}\n\n**Kit:** ${res.kitInstructions || 'Water bottle, polished gear'}\n\n**Refreshments:** ${res.refreshmentsPlan || 'Official refreshments arranged.'}`;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-reply-' + Date.now(),
          sender: 'ai',
          text: replyText,
          applyPayload: res,
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-err-' + Date.now(),
          sender: 'ai',
          text: `Could not generate plan: ${err.message}. Please try again.`,
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // Handle custom query submission from manual input
  const handleSendCustomChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const query = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [
      ...prev,
      { id: 'user-' + Date.now(), sender: 'admin', text: query },
    ]);
    setAiLoading(true);

    try {
      const currentEvt = catalogOptions.find((e) => e.key === selectedEventKey);
      const res = await eventsApi.generateAIEventPlan({
        eventKey: selectedEventKey,
        eventName: currentEvt?.name || selectedEventKey,
        promptType: 'comprehensive',
        customPrompt: query,
        currentPlan: aiResult || undefined,
      });

      setAiResult(res);

      const segmentsText = Array.isArray(res.taskSegments) && res.taskSegments.length > 0
        ? `\n\n**Task Segments**\n${res.taskSegments.map((s) => `• ${s.segmentName} — Lead: ${s.leadRole} (${s.volunteerCount || 4} volunteers)`).join('\n')}`
        : '';
      const logisticsText = Array.isArray(res.logisticsItems) && res.logisticsItems.length > 0
        ? `\n\n**Logistics:** ${res.logisticsItems.join(', ')}`
        : '';

      const replyText = res.replySummary
        ? `${res.replySummary}${segmentsText}${logisticsText}`
        : `**Plan Suggestion for "${query}"**\n\n• Scheduled for ${currentEvt?.name || 'this event'} (${res.timeline?.[0] || 'morning'} start).\n• **Duty Force:** ${res.dutyAppointments?.slice(0, 4).join(', ') || 'Core Pilot Squad'}\n• **Dress Code:** ${res.dressCode || 'Uniform No. 1'}${segmentsText}${logisticsText}`;

      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-custom-' + Date.now(),
          sender: 'ai',
          text: replyText,
          applyPayload: res,
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-err-' + Date.now(),
          sender: 'ai',
          text: `Could not process request: ${err.message}`,
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // Publish Event Notice
  const [notifyEventByEmail, setNotifyEventByEmail] = useState(false);

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    setSavingDraft(true);
    try {
      const res = await eventsApi.createInstitutionalEventDraft(eventForm);
      let publishMsg = 'Event notice published and broadcasted to cadet dashboard!';
      if (res?.data?._id) {
        try {
          const pubRes = await eventsApi.approveAndPublishEvent(res.data._id, {
            notifyByEmail: notifyEventByEmail,
          });
          if (pubRes?.message) publishMsg = pubRes.message;
        } catch {
          // fallback
        }
      }
      setNotifyEventByEmail(false);
      onBanner('success', publishMsg);
      loadData();
      setActiveTab('squad_roster');
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setSavingDraft(false);
    }
  };

  // Approve & Broadcast Notice (CTO Action)
  const handleApproveBroadcast = async (eventId) => {
    try {
      await eventsApi.approveAndPublishEvent(eventId);
      onBanner('success', 'Event circular approved and broadcasted to all cadet dashboards!');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Active Events for Squad Roster (only approved/published, not completed/cancelled/draft)
  const activeEvents = events.filter(
    (e) => e.status === 'approved_published'
  );

  // Active Event for Roster — only match from activeEvents, NO silent fallback
  const currentEvent = activeEvents.find((e) => String(e._id) === String(selectedEventId)) || null;

  // Tab 3: Add Dynamic Role
  const handleAddCustomRole = async () => {
    if (!currentEvent || !newRoleName.trim()) return;
    const existing = currentEvent.roleQuotas || [];
    const updated = [
      ...existing,
      { roleName: newRoleName.trim(), neededStrength: Number(newRoleStrength) || 5 },
    ];
    try {
      await eventsApi.updateEventRoles(currentEvent._id, updated);
      onBanner('success', `Role "${newRoleName.trim()}" added with needed quota of ${newRoleStrength}!`);
      setNewRoleName('');
      setNewRoleStrength(10);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Tab 3: Remove Dynamic Role
  const handleRemoveRole = async (roleName) => {
    if (!currentEvent) return;
    const updated = (currentEvent.roleQuotas || []).filter((r) => r.roleName !== roleName);
    try {
      await eventsApi.updateEventRoles(currentEvent._id, updated);
      onBanner('success', `Role "${roleName}" removed.`);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Tab 3: Toggle Confirm / Pending status
  const handleToggleConfirmStatus = async (cadetId, currentStatus) => {
    if (!currentEvent) return;
    const newStatus = (currentStatus === 'confirmed' || currentStatus === 'nominated') ? 'pending' : 'confirmed';
    try {
      const updatedVolunteers = (currentEvent.volunteers || []).map((v) => {
        if (String(v.cadetId) === String(cadetId)) {
          return {
            cadetId: v.cadetId,
            status: newStatus,
            assignedRole: v.assignedRole || v.rolePreference,
            rollCall: v.rollCall || 'none',
          };
        }
        return {
          cadetId: v.cadetId,
          status: v.status,
          assignedRole: v.assignedRole,
          rollCall: v.rollCall || 'none',
        };
      });

      await eventsApi.nominateEventSquad(currentEvent._id, updatedVolunteers);
      onBanner('success', `Cadet status updated: ${newStatus.toUpperCase()}`);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Tab 3: Roll Call checkbox (Present = P / Absent = A)
  const handleToggleRollCall = async (cadetId, isCurrentlyPresent) => {
    if (!currentEvent) return;
    const nextRollCall = isCurrentlyPresent ? 'absent' : 'present';

    try {
      const records = [{
        cadetId,
        rollCall: nextRollCall,
        status: nextRollCall === 'present' ? 'attended' : 'absent',
      }];
      await eventsApi.markEventAttendance(currentEvent._id, records);
      onBanner('success', nextRollCall === 'present' ? 'Marked Present.' : 'Marked Absent.');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Sync voting deadline & reporting time inputs when selected active event changes
  useEffect(() => {
    if (!currentEvent) {
      setVotingDeadlineInput('');
      setReportingTimeInput('');
      return;
    }
    setVotingDeadlineInput(toLocalDateTimeInput(currentEvent.votingDeadline));
    setReportingTimeInput(currentEvent.reportingTime || '');
    setSquadPage(1);
  }, [currentEvent?._id, currentEvent?.votingDeadline, currentEvent?.reportingTime]);

  useEffect(() => {
    setSquadPage(1);
  }, [selectedRoleFilter, squadWingFilter]);

  useEffect(() => {
    setPastPage(1);
  }, [pastYearFilter, pastCategoryFilter]);

  // Tab 3: Open / Close / Reopen Voting & Optional Auto-Close Deadline
  const handleUpdateVoting = async ({ votingOpen, saveDeadlineOnly = false }) => {
    if (!currentEvent) return;
    setUpdatingVoting(true);
    try {
      const payload = {
        votingDeadline: votingDeadlineInput ? new Date(votingDeadlineInput).toISOString() : null,
      };
      if (!saveDeadlineOnly) payload.votingOpen = votingOpen;
      await eventsApi.updateEventVoting(currentEvent._id, payload);
      onBanner(
        'success',
        saveDeadlineOnly
          ? 'Voting deadline updated.'
          : votingOpen
          ? 'Role voting is now open for cadets.'
          : 'Role voting closed.'
      );
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setUpdatingVoting(false);
    }
  };

  // Finish Event / Edit Highlights handlers
  const openFinishModal = (evt, mode = 'finish') => {
    setFinishForm({
      recognition: Array.isArray(evt.dossier?.impactMetrics) ? evt.dossier.impactMetrics.join(', ') : '',
      summary: evt.dossier?.summary || '',
      momentsLink: evt.dossier?.momentsLink || '',
      photos: Array.isArray(evt.dossier?.photos) ? evt.dossier.photos.slice(0, 2) : [],
    });
    setFinishModal({ mode, event: evt });
  };

  const handleUploadMomentPhoto = async (file) => {
    if (!file || !finishModal?.event?._id) return;
    if ((finishForm.photos || []).length >= 2) {
      onBanner('error', 'Maximum 2 moment photos allowed per event.');
      return;
    }
    setFinishPhotoUploading(true);
    try {
      const compressed = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);
      const res = await eventsApi.uploadEventMomentPhoto(finishModal.event._id, compressed);
      setFinishForm((prev) => ({ ...prev, photos: res.data?.photos || prev.photos }));
      onBanner('success', 'Moment photo uploaded.');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setFinishPhotoUploading(false);
    }
  };

  const handleSaveFinishOrEdit = async (e) => {
    e.preventDefault();
    if (!finishModal?.event?._id) return;
    setFinishSaving(true);
    try {
      const evt = finishModal.event;
      const payload = {
        impactMetrics: finishForm.recognition
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        summary: finishForm.summary.trim(),
        momentsLink: finishForm.momentsLink.trim(),
        photos: finishForm.photos.slice(0, 2),
      };
      if (finishModal.mode === 'finish') {
        const presentSD = (evt.volunteers || []).filter(
          (v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SD'
        ).length;
        const presentSW = (evt.volunteers || []).filter(
          (v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SW'
        ).length;
        payload.turnoutSD = presentSD;
        payload.turnoutSW = presentSW;
      }
      await eventsApi.saveEventDossier(evt._id, payload);
      onBanner(
        'success',
        finishModal.mode === 'finish'
          ? 'Event finished and moved to Past Events.'
          : 'Past event highlights updated.'
      );
      setFinishModal(null);
      if (finishModal.mode === 'finish') {
        setSelectedEventId('');
        setActiveTab('dossier');
      }
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setFinishSaving(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!deleteEventTarget?._id) return;
    setDeletingEvent(true);
    try {
      await eventsApi.deleteInstitutionalEvent(deleteEventTarget._id);
      onBanner('success', `Deleted "${deleteEventTarget.title}".`);
      setDeleteEventTarget(null);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingEvent(false);
    }
  };

  const handleConfirmDeleteYear = async () => {
    if (!deleteYearTarget) return;
    setDeletingEvent(true);
    try {
      const res = await eventsApi.deleteCompletedEventsByYear(deleteYearTarget);
      onBanner('success', res.message || `Deleted completed events from ${deleteYearTarget}.`);
      setDeleteYearTarget(null);
      setPastYearFilter('ALL');
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    } finally {
      setDeletingEvent(false);
    }
  };

  // Tab 3: Set Reporting Time & Notify
  const handleSaveReportingTime = async () => {
    if (!currentEvent || !reportingTimeInput.trim()) return;
    try {
      await eventsApi.setReportingTime(currentEvent._id, reportingTimeInput.trim());
      onBanner('success', `Reporting time set to "${reportingTimeInput.trim()}" and notified to selected cadets!`);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
    }
  };

  // Print Nominal Roll Trigger
  const handlePrintNominalRoll = () => {
    window.print();
  };

  return (
    <div className="camp-dashboard">
      {/* ── Event Demography Card ────────────────────────────────────────────── */}
      <div className="card camp-demography-card">
        <div className="camp-demography-inner">
          <div className="camp-demography-content">
            <h1 className="camp-main-heading">Event Management</h1>
            <p className="camp-sub-heading">
              Comprehensive institutional event management, ceremonial protocol planning, platoon squad allocations, live morning muster roll calls, and NAAC accreditation archival records across 3 Assam Bn SD &amp; 62 Assam Bn SW.
            </p>
          </div>
          <div className="camp-demography-actions">
            <button
              type="button"
              className={`btn-event-quick-tab ${activeTab === 'ai_studio' ? 'active' : ''}`}
              onClick={() => setActiveTab('ai_studio')}
            >
              Publish Event
            </button>
            <button
              type="button"
              className={`btn-event-quick-tab ${activeTab === 'squad_roster' ? 'active' : ''}`}
              onClick={() => setActiveTab('squad_roster')}
            >
              Event Squads
            </button>
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ─────────────────────────────────────────────────── */}
      <div className="camp-tabs-nav">
        <button
          className={`camp-tab-btn${activeTab === 'calendar' ? ' active' : ''}`}
          onClick={() => setActiveTab('calendar')}
        >
          Event Calendar
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'ai_studio' ? ' active' : ''}`}
          onClick={() => setActiveTab('ai_studio')}
        >
          Publish Event
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'squad_roster' ? ' active' : ''}`}
          onClick={() => setActiveTab('squad_roster')}
        >
          Event Squads
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'dossier' ? ' active' : ''}`}
          onClick={() => setActiveTab('dossier')}
        >
          Past Events
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'settings' ? ' active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Event Settings
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: EVENT CALENDAR & SCHEDULE                                      */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'calendar' && (
        <div>
          <SharedEventCalendar
            items={calendarItems}
            catalogItems={catalogItems}
            onSelectEvent={(item) => {
              setSelectedEventId(item.id);
              setActiveTab('squad_roster');
            }}
            onPlanEvent={(params) => {
              if (params.eventKey) {
                setSelectedEventKey(params.eventKey);
              }
              setEventForm((prev) => ({
                ...prev,
                ...(params.date ? { date: params.date } : {}),
                ...(params.title ? { title: params.title } : {}),
                ...(params.category ? { eventType: params.category } : {}),
              }));
              setActiveTab('ai_studio');
            }}
          />
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: PUBLISH EVENT (Clean Centered Form + Sarthi AI Slide-Over)     */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'ai_studio' && (
        <div style={{ maxWidth: 820, margin: '0 auto' }}>
          <div className="card" style={{ padding: '22px 24px', borderTop: '4px solid var(--navy, #1a237e)' }}>
            {/* Header with Ask Sarthi AI trigger */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', paddingBottom: 14, marginBottom: 16, borderBottom: '1px solid #e2e8f0' }}>
              <div>
                <h2 style={{ margin: '0 0 3px', fontSize: '1.15rem', color: 'var(--navy, #1a237e)' }}>
                  Publish Event
                </h2>
                <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748b' }}>
                  Select an event from your calendar or fill the details below. Use Sarthi AI to draft activities, timeline, and duties.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSarthiDrawerOpen(true)}
                style={{
                  borderColor: 'var(--navy, #1a237e)',
                  color: 'var(--navy, #1a237e)',
                  fontWeight: 700,
                  padding: '8px 16px',
                  whiteSpace: 'nowrap',
                }}
              >
                Ask Sarthi AI
              </button>
            </div>

            {/* Event Quick-Picker (live from Event Settings) */}
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Select Event Template
              </label>
              <select
                className="form-select"
                style={{ width: '100%', fontSize: '0.88rem', padding: '9px 12px', fontWeight: 600 }}
                value={selectedEventKey}
                onChange={(e) => handleSelectEventForPlanning(e.target.value)}
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <optgroup key={cat.key} label={cat.label}>
                    {catalogOptions
                      .filter((e) => e.category === cat.key)
                      .map((e) => (
                        <option key={e.key} value={e.key}>
                          {e.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <form onSubmit={handleSaveDraft}>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label className="form-label" style={{ fontSize: '0.8rem' }}>Event Title *</label>
                <input
                  type="text"
                  className="form-input"
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  required
                />
              </div>

              <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 12 }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Category</label>
                  <select
                    className="form-select"
                    value={eventForm.eventType}
                    onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}
                  >
                    {EVENT_CATEGORIES.map((cat) => (
                      <option key={cat.key} value={cat.key}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Event Date *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={eventForm.date}
                    onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 12 }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Venue *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.venue}
                    onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Dress Code *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.dressCode}
                    onChange={(e) => setEventForm({ ...eventForm, dressCode: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 12 }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Kit Instructions</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.kitInstructions}
                    onChange={(e) => setEventForm({ ...eventForm, kitInstructions: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Refreshments / Logistics</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.refreshmentsPlan}
                    onChange={(e) => setEventForm({ ...eventForm, refreshmentsPlan: e.target.value })}
                  />
                </div>
              </div>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.84rem',
                  color: '#1e293b',
                  marginTop: 6,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={notifyEventByEmail}
                  onChange={(e) => setNotifyEventByEmail(e.target.checked)}
                />
                <span>Notify active cadets by email</span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="submit" className="btn-primary" style={{ padding: '10px 26px' }} disabled={savingDraft}>
                  {savingDraft ? 'Publishing…' : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Slide-Over Right Drawer: Sarthi AI (Bubble-Free Document UI) ─────── */}
      {sarthiDrawerOpen && (
        <div
          className="sarthi-drawer-backdrop"
          onClick={() => setSarthiDrawerOpen(false)}
        >
          <aside
            className="sarthi-drawer-panel"
            onClick={(e) => e.stopPropagation()}
            aria-label="Sarthi AI Planner"
          >
            {/* Flat Clean Header */}
            <div className="sarthi-drawer-header">
              <div style={{ minWidth: 0 }}>
                <div className="sarthi-drawer-title">Sarthi AI</div>
                <div className="sarthi-drawer-sub">
                  {catalogOptions.find((e) => e.key === selectedEventKey)?.name || 'Event Planner'}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  className="sarthi-clear-btn"
                  onClick={() => initChatForEvent(selectedEventKey, true)}
                  disabled={aiLoading}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="sarthi-close-btn"
                  onClick={() => setSarthiDrawerOpen(false)}
                  aria-label="Close Sarthi AI"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Bubble-Free Document Reading Canvas */}
            <div ref={chatScrollRef} className="sarthi-drawer-body">
              {chatMessages.map((msg) => {
                const isAI = msg.sender === 'ai';
                return (
                  <div
                    key={msg.id}
                    className={isAI ? 'sarthi-msg-ai' : 'sarthi-msg-user'}
                  >
                    {isAI ? (
                      <>
                        <div className="sarthi-doc-content">
                          {renderAiDocument(msg.text)}
                        </div>

                        {msg.applyPayload && (
                          <div style={{ marginTop: 10 }}>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ padding: '7px 14px', fontSize: '0.8rem' }}
                              onClick={() => handleChatOptionClick({ action: 'apply', payload: msg.applyPayload })}
                            >
                              Apply to Form
                            </button>
                          </div>
                        )}

                        {msg.options && msg.options.length > 0 && (
                          <div className="sarthi-chip-row">
                            {msg.options.map((opt, oi) => (
                              <button
                                key={oi}
                                type="button"
                                disabled={aiLoading}
                                className="sarthi-chip-btn"
                                onClick={() => handleChatOptionClick(opt)}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="sarthi-user-pill">{msg.text}</div>
                    )}
                  </div>
                );
              })}

              {aiLoading && (
                <div className="sarthi-planning-row">
                  <span className="sarthi-pulse-dot" />
                  <span>Planning…</span>
                </div>
              )}
            </div>

            {/* Always-Visible Bottom Composer */}
            <form onSubmit={handleSendCustomChat} className="sarthi-composer">
              <input
                type="text"
                className="sarthi-composer-input"
                placeholder="Ask Sarthi AI anything about this event…"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={aiLoading}
              />
              <button
                type="submit"
                className="btn-primary"
                style={{ padding: '8px 16px', fontSize: '0.84rem', borderRadius: 999, flexShrink: 0 }}
                disabled={aiLoading || !chatInput.trim()}
              >
                Send
              </button>
            </form>
          </aside>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: EVENT SQUADS (Single Flat Container, Zero Box Clutter)         */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'squad_roster' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden', borderTop: '4px solid var(--navy, #1a237e)' }}>
          {/* Row 1: Event Selector + Voting Toggle + Finish Event + Print link */}
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ minWidth: 0, flex: '1 1 280px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <select
                  className="form-select"
                  style={{ maxWidth: 340, fontSize: '0.9rem', fontWeight: 700, padding: '7px 10px' }}
                  value={selectedEventId}
                  onChange={(e) => { setSelectedEventId(e.target.value); setSelectedRoleFilter('ALL'); setSquadWingFilter('ALL'); }}
                  disabled={activeEvents.length === 0}
                >
                  {activeEvents.length === 0 ? (
                    <option value="">No active event</option>
                  ) : (
                    <>
                      <option value="">Select active event…</option>
                      {activeEvents.map((evt) => (
                        <option key={evt._id} value={evt._id}>
                          {evt.title} — {formatDateIST(evt.date)}
                        </option>
                      ))}
                    </>
                  )}
                </select>

                {currentEvent && (
                  <span
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: currentEvent.votingOpen ? '#dcfce7' : currentEvent.votingDeadline ? '#fef3c7' : '#f1f5f9',
                      color: currentEvent.votingOpen ? '#166534' : currentEvent.votingDeadline ? '#92400e' : '#475569',
                    }}
                  >
                    {currentEvent.votingOpen ? 'Voting Open' : currentEvent.votingDeadline ? 'Voting Closed' : 'Voting Not Open'}
                  </span>
                )}
              </div>

              {currentEvent && (
                <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  {formatDateIST(currentEvent.date)} · {currentEvent.venue} · {currentEvent.dressCode || 'Standard Uniform'} · Reporting:{' '}
                  <strong style={{ color: currentEvent.reportingTime ? '#166534' : '#64748b' }}>
                    {currentEvent.reportingTime || 'Not set'}
                  </strong>
                </p>
              )}
            </div>

            {currentEvent && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: '0.82rem', padding: '7px 14px' }}
                  disabled={updatingVoting}
                  onClick={() => handleUpdateVoting({ votingOpen: !currentEvent.votingOpen })}
                >
                  {updatingVoting ? 'Updating…' : currentEvent.votingOpen ? 'Close Voting' : currentEvent.votingDeadline ? 'Reopen Voting' : 'Open Voting'}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ fontSize: '0.82rem', padding: '7px 14px' }}
                  onClick={() => openFinishModal(currentEvent, 'finish')}
                >
                  Finish Event
                </button>
                <button
                  type="button"
                  onClick={handlePrintNominalRoll}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.8rem', textDecoration: 'underline', cursor: 'pointer', padding: '4px 6px' }}
                >
                  Print
                </button>
              </div>
            )}
          </div>

          {!currentEvent ? (
            <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
              <p style={{ margin: '0 0 6px', fontSize: '0.96rem', fontWeight: 600, color: '#334155' }}>
                {activeEvents.length === 0 ? 'No Active Event' : 'Select an Active Event'}
              </p>
              <p style={{ margin: 0, fontSize: '0.84rem' }}>
                {activeEvents.length === 0
                  ? 'Publish an event from the Publish Event tab to open role voting and manage squads.'
                  : 'Choose an event from the dropdown above to open role voting and manage squads.'}
              </p>
            </div>
          ) : (
            <>
              {/* Row 2: Optional Auto-Close Voting Deadline */}
              <div style={{ padding: '9px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ color: '#475569', fontWeight: 600 }}>Auto-close voting (optional):</span>
                  <input
                    type="datetime-local"
                    value={votingDeadlineInput}
                    onChange={(e) => setVotingDeadlineInput(e.target.value)}
                    style={{ padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: '0.78rem', background: '#ffffff' }}
                  />
                  <button
                    type="button"
                    disabled={updatingVoting}
                    onClick={() => handleUpdateVoting({ saveDeadlineOnly: true })}
                    style={{ padding: '4px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#ffffff', color: '#1e293b', fontWeight: 600, cursor: 'pointer', fontSize: '0.78rem' }}
                  >
                    Save
                  </button>
                </div>
                <span style={{ color: '#64748b' }}>
                  Each cadet votes for 1 role only.
                </span>
              </div>

              {/* Row 3: Role Dropdown + Wing Filter + Add Role toggle */}
              <div style={{ padding: '12px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <label htmlFor="squad-role-filter" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155', margin: 0 }}>
                      Role:
                    </label>
                    <select
                      id="squad-role-filter"
                      value={selectedRoleFilter}
                      onChange={(e) => setSelectedRoleFilter(e.target.value)}
                      style={{ padding: '6px 12px', fontSize: '0.84rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#ffffff' }}
                    >
                      <option value="ALL">All Roles ({(currentEvent.volunteers || []).length})</option>
                      {(currentEvent.roleQuotas || []).map((rq) => {
                        const count = (currentEvent.volunteers || []).filter(
                          (v) => v.rolePreference === rq.roleName || v.assignedRole === rq.roleName
                        ).length;
                        return (
                          <option key={rq.roleName} value={rq.roleName}>
                            {rq.roleName} ({count}/{rq.neededStrength})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <WingFilter
                    id="squad-wing-filter"
                    value={squadWingFilter}
                    onChange={setSquadWingFilter}
                  />

                  {selectedRoleFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => {
                        handleRemoveRole(selectedRoleFilter);
                        setSelectedRoleFilter('ALL');
                      }}
                      style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Remove role
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddRole((prev) => !prev)}
                  style={{ background: 'none', border: 'none', color: 'var(--navy, #1a237e)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  {showAddRole ? 'Close' : '+ Add Role'}
                </button>
              </div>

              {showAddRole && (
                <div style={{ padding: '10px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    placeholder="Role name (e.g. Guard of Honour)"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    style={{ flex: '1 1 200px', maxWidth: 280, padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: '0.82rem' }}
                  />
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={newRoleStrength}
                    onChange={(e) => setNewRoleStrength(e.target.value)}
                    aria-label="Cadets needed"
                    style={{ width: 72, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: '0.82rem', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '6px 14px', fontSize: '0.8rem' }}
                    onClick={async () => {
                      await handleAddCustomRole();
                      setShowAddRole(false);
                    }}
                  >
                    Add
                  </button>
                </div>
              )}

              {/* Row 4: Clean Flat Table (Reg. No. | Name | Year | Att% | Role | Status | Roll Call) */}
              {(() => {
                const volunteers = currentEvent.volunteers || [];
                const filtered = volunteers.filter((v) => {
                  const matchRole =
                    selectedRoleFilter === 'ALL' ||
                    v.rolePreference === selectedRoleFilter ||
                    v.assignedRole === selectedRoleFilter;
                  const matchWing =
                    squadWingFilter === 'ALL' ||
                    String(v.wing || 'SD').toUpperCase() === squadWingFilter;
                  return matchRole && matchWing;
                });
                const totalPages = Math.max(1, Math.ceil(filtered.length / EVENT_PAGE_SIZE));
                const safePage = Math.min(squadPage, totalPages);
                const pageRows = filtered.slice((safePage - 1) * EVENT_PAGE_SIZE, safePage * EVENT_PAGE_SIZE);

                return (
                  <>
                    <div className="table-responsive">
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                            <th style={{ padding: '10px 20px', fontWeight: 600 }}>Reg. No.</th>
                            <th style={{ padding: '10px 12px', fontWeight: 600 }}>Name</th>
                            <th style={{ padding: '10px 12px', fontWeight: 600 }}>Year</th>
                            <th style={{ padding: '10px 12px', fontWeight: 600 }}>Att%</th>
                            <th style={{ padding: '10px 12px', fontWeight: 600 }}>Role</th>
                            <th style={{ padding: '10px 12px', fontWeight: 600, textAlign: 'center' }}>Status</th>
                            <th style={{ padding: '10px 20px', fontWeight: 600, textAlign: 'center' }}>Roll Call</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageRows.length === 0 ? (
                            <tr>
                              <td colSpan={7} style={{ padding: '32px 20px', textAlign: 'center', color: '#64748b' }}>
                                {volunteers.length === 0
                                  ? currentEvent.votingOpen
                                    ? 'Waiting for cadet votes.'
                                    : 'No votes yet. Add roles and click Open Voting.'
                                  : 'No cadets match the selected filter.'}
                              </td>
                            </tr>
                          ) : (
                            pageRows.map((vol) => {
                              const isConfirmed =
                                vol.status === 'confirmed' ||
                                vol.status === 'nominated' ||
                                vol.status === 'attended';
                              const isPresent =
                                vol.rollCall === 'present' || vol.status === 'attended';
                              const hasAtt =
                                vol.attendancePercent !== null &&
                                vol.attendancePercent !== undefined;

                              return (
                                <tr key={vol.cadetId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '10px 20px', fontFamily: 'monospace', color: '#334155' }}>
                                    {vol.regimentalNo || '—'}
                                  </td>
                                  <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>
                                    {vol.name}
                                  </td>
                                  <td style={{ padding: '10px 12px', color: '#475569' }}>
                                    Y{vol.year || 1}
                                  </td>
                                  <td style={{ padding: '10px 12px', fontWeight: 600, color: !hasAtt ? '#94a3b8' : vol.attendancePercent >= 75 ? '#166534' : '#b91c1c' }}>
                                    {hasAtt ? `${vol.attendancePercent}%` : '—'}
                                  </td>
                                  <td style={{ padding: '10px 12px', color: '#334155' }}>
                                    {vol.rolePreference || vol.assignedRole || '—'}
                                  </td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleConfirmStatus(vol.cadetId, isConfirmed ? 'confirmed' : 'pending')}
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        fontWeight: 600,
                                        fontSize: '0.82rem',
                                        color: isConfirmed ? '#166534' : '#92400e',
                                        cursor: 'pointer',
                                        textDecoration: 'underline',
                                        textUnderlineOffset: '3px',
                                      }}
                                    >
                                      {isConfirmed ? 'Confirmed' : 'Pending'}
                                    </button>
                                  </td>
                                  <td style={{ padding: '10px 20px', textAlign: 'center' }}>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', color: isPresent ? '#166534' : '#64748b' }}>
                                      <input
                                        type="checkbox"
                                        checked={isPresent}
                                        onChange={() => handleToggleRollCall(vol.cadetId, isPresent)}
                                      />
                                      <span>{isPresent ? 'P' : 'A'}</span>
                                    </label>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div style={{ padding: '0 16px' }}>
                      <Pagination
                        currentPage={safePage}
                        totalItems={filtered.length}
                        pageSize={EVENT_PAGE_SIZE}
                        onPageChange={setSquadPage}
                        itemLabel="cadets"
                      />
                    </div>
                  </>
                );
              })()}

              {/* Row 5: Clean Reporting Time Strip */}
              <div style={{ padding: '12px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <label htmlFor="event-reporting-time" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', margin: 0 }}>
                    Reporting Time:
                  </label>
                  <input
                    id="event-reporting-time"
                    type="text"
                    placeholder="e.g. 06:45 AM"
                    value={reportingTimeInput}
                    onChange={(e) => setReportingTimeInput(e.target.value)}
                    style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: '0.82rem', width: 120, background: '#ffffff' }}
                  />
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '7px 16px', fontSize: '0.82rem' }}
                  onClick={handleSaveReportingTime}
                >
                  Save &amp; Notify
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: PAST EVENTS (Single Flat Table, Completed Events Only)         */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'dossier' && (() => {
        const completedEvents = events.filter((e) => e.status === 'completed');
        const availableYears = Array.from(
          new Set(
            completedEvents
              .map((e) => (e.date ? new Date(e.date).getFullYear() : null))
              .filter(Boolean)
          )
        ).sort((a, b) => b - a);

        const filteredPast = completedEvents.filter((evt) => {
          const yr = evt.date ? String(new Date(evt.date).getFullYear()) : '';
          const matchYear = pastYearFilter === 'ALL' || yr === pastYearFilter;
          const matchCat = pastCategoryFilter === 'ALL' || evt.eventType === pastCategoryFilter;
          return matchYear && matchCat;
        });

        const totalPages = Math.max(1, Math.ceil(filteredPast.length / EVENT_PAGE_SIZE));
        const safePage = Math.min(pastPage, totalPages);
        const pageRows = filteredPast.slice((safePage - 1) * EVENT_PAGE_SIZE, safePage * EVENT_PAGE_SIZE);

        return (
          <div className="card" style={{ padding: 0, overflow: 'hidden', borderTop: '4px solid var(--navy, #1a237e)' }}>
            {/* Single Toolbar Row */}
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <label htmlFor="past-year-filter" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155', margin: 0 }}>Year:</label>
                  <select
                    id="past-year-filter"
                    value={pastYearFilter}
                    onChange={(e) => setPastYearFilter(e.target.value)}
                    style={{ padding: '6px 10px', fontSize: '0.84rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#ffffff' }}
                  >
                    <option value="ALL">All</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={String(yr)}>{yr}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <label htmlFor="past-cat-filter" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155', margin: 0 }}>Category:</label>
                  <select
                    id="past-cat-filter"
                    value={pastCategoryFilter}
                    onChange={(e) => setPastCategoryFilter(e.target.value)}
                    style={{ padding: '6px 10px', fontSize: '0.84rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#ffffff' }}
                  >
                    <option value="ALL">All</option>
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                  {filteredPast.length} event{filteredPast.length === 1 ? '' : 's'}
                </span>
              </div>

              {canDeleteEvents && (
                <button
                  type="button"
                  disabled={pastYearFilter === 'ALL'}
                  onClick={() => setDeleteYearTarget(pastYearFilter)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    borderRadius: 6,
                    border: '1px solid #fecaca',
                    background: '#ffffff',
                    color: '#dc2626',
                    cursor: pastYearFilter === 'ALL' ? 'not-allowed' : 'pointer',
                    opacity: pastYearFilter === 'ALL' ? 0.45 : 1,
                  }}
                >
                  Delete Year
                </button>
              )}
            </div>

            {/* Clean Flat Table */}
            <div className="table-responsive">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '10px 20px', fontWeight: 600, whiteSpace: 'nowrap' }}>Date</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>Event</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, whiteSpace: 'nowrap' }}>Squad Strength</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600 }}>Recognition</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, whiteSpace: 'nowrap' }}>Moments</th>
                    <th style={{ padding: '10px 20px', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                        No completed events found for this filter.
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((evt) => {
                      const sd = evt.dossier?.turnoutSD || 0;
                      const sw = evt.dossier?.turnoutSW || 0;
                      const total = evt.dossier?.totalTurnout ?? (sd + sw);
                      const recList = Array.isArray(evt.dossier?.impactMetrics) ? evt.dossier.impactMetrics : [];
                      const photoCount = Array.isArray(evt.dossier?.photos) ? evt.dossier.photos.length : 0;
                      const link = evt.dossier?.momentsLink || '';

                      return (
                        <tr key={evt._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 20px', whiteSpace: 'nowrap', fontFamily: 'monospace', color: '#334155' }}>
                            {formatDateIST(evt.date)}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a' }}>{evt.title}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{getCategoryLabel(evt.eventType)}</div>
                          </td>
                          <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', fontWeight: 600, color: '#0f172a' }} title={`SD: ${sd} • SW: ${sw}`}>
                            {total}
                          </td>
                          <td style={{ padding: '10px 12px', color: '#334155', maxWidth: 260 }}>
                            {recList.length > 0 ? recList.join(' • ') : '—'}
                          </td>
                          <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                            {link ? (
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: 'var(--navy, #1a237e)', fontWeight: 600, textDecoration: 'none' }}
                              >
                                View Link →
                              </a>
                            ) : photoCount > 0 ? (
                              <button
                                type="button"
                                onClick={() => setViewEventModal(evt)}
                                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--navy, #1a237e)', fontWeight: 600, cursor: 'pointer' }}
                              >
                                {photoCount} photo{photoCount === 1 ? '' : 's'}
                              </button>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '10px 20px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => setViewEventModal(evt)}
                                title="View summary"
                                aria-label={`View ${evt.title}`}
                                style={{ width: 30, height: 30, borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#1e293b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => openFinishModal(evt, 'edit')}
                                title="Edit highlights"
                                aria-label={`Edit ${evt.title}`}
                                style={{ width: 30, height: 30, borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#1e293b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M12 20h9" />
                                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                                </svg>
                              </button>
                              {canDeleteEvents && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteEventTarget(evt)}
                                  title="Delete event"
                                  aria-label={`Delete ${evt.title}`}
                                  style={{ width: 30, height: 30, borderRadius: 6, border: '1px solid #fecaca', background: '#ffffff', color: '#dc2626', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3 6h18" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  </svg>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ padding: '0 16px' }}>
              <Pagination
                currentPage={safePage}
                totalItems={filteredPast.length}
                pageSize={EVENT_PAGE_SIZE}
                onPageChange={setPastPage}
                itemLabel="events"
              />
            </div>
          </div>
        );
      })()}

      {/* ── Modal: Finish Event / Edit Highlights ────────────────────────────── */}
      {finishModal && (() => {
        const evt = finishModal.event;
        const presentSD = finishModal.mode === 'finish'
          ? (evt.volunteers || []).filter((v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SD').length
          : (evt.dossier?.turnoutSD || 0);
        const presentSW = finishModal.mode === 'finish'
          ? (evt.volunteers || []).filter((v) => (v.rollCall === 'present' || v.status === 'attended') && v.wing === 'SW').length
          : (evt.dossier?.turnoutSW || 0);

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => !finishSaving && setFinishModal(null)}>
            <div style={{ background: '#ffffff', borderRadius: 10, maxWidth: 480, width: '100%', boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--navy, #1a237e)' }}>
                  {finishModal.mode === 'finish' ? 'Finish Event' : 'Edit Highlights'}
                </h3>
                <button type="button" disabled={finishSaving} onClick={() => setFinishModal(null)} style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}>✕</button>
              </div>
              <form onSubmit={handleSaveFinishOrEdit} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottom: '1px solid #e2e8f0', fontSize: '0.86rem' }}>
                  <span style={{ color: '#475569' }}>Squad Strength</span>
                  <strong style={{ color: '#0f172a' }}>{presentSD + presentSW} (SD {presentSD} · SW {presentSW})</strong>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Recognition / Highlights</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. VC Appreciation, Best Drill Unit"
                    value={finishForm.recognition}
                    onChange={(e) => setFinishForm((p) => ({ ...p, recognition: e.target.value }))}
                  />
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Separate multiple items with commas.</span>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Short Summary (optional)</label>
                  <textarea
                    rows={2}
                    className="form-input"
                    placeholder="Brief note on how the event went"
                    value={finishForm.summary}
                    onChange={(e) => setFinishForm((p) => ({ ...p, summary: e.target.value }))}
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Moments Link (Instagram / X / Drive)</label>
                  <input
                    type="url"
                    className="form-input"
                    placeholder="https://www.instagram.com/p/..."
                    value={finishForm.momentsLink}
                    onChange={(e) => setFinishForm((p) => ({ ...p, momentsLink: e.target.value }))}
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Best Moment Photos (max 2, auto-compressed)</label>
                  {finishForm.photos.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      {finishForm.photos.map((url, idx) => (
                        <div key={idx} style={{ position: 'relative', width: 76, height: 56, borderRadius: 6, overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                          <img src={url} alt="Event moment" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button
                            type="button"
                            onClick={() => setFinishForm((p) => ({ ...p, photos: p.photos.filter((_, i) => i !== idx) }))}
                            style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: '50%', border: 'none', background: 'rgba(15,23,42,0.7)', color: '#fff', fontSize: '0.68rem', cursor: 'pointer', lineHeight: 1 }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {finishForm.photos.length < 2 && (
                    <input
                      type="file"
                      accept="image/*"
                      disabled={finishPhotoUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadMomentPhoto(file);
                        e.target.value = '';
                      }}
                    />
                  )}
                  {finishPhotoUploading && <span style={{ fontSize: '0.74rem', color: '#64748b' }}>Compressing &amp; uploading…</span>}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                  <button type="button" className="btn-secondary" disabled={finishSaving} onClick={() => setFinishModal(null)}>Cancel</button>
                  <button type="submit" className="btn-primary" disabled={finishSaving || finishPhotoUploading}>
                    {finishSaving ? 'Saving…' : finishModal.mode === 'finish' ? 'Move to Past Events' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ── Modal: Read-Only Past Event Summary ──────────────────────────────── */}
      {viewEventModal && (() => {
        const evt = viewEventModal;
        const sd = evt.dossier?.turnoutSD || 0;
        const sw = evt.dossier?.turnoutSW || 0;
        const total = evt.dossier?.totalTurnout ?? (sd + sw);
        const recList = Array.isArray(evt.dossier?.impactMetrics) ? evt.dossier.impactMetrics : [];
        const photos = Array.isArray(evt.dossier?.photos) ? evt.dossier.photos : [];
        const attended = (evt.volunteers || []).filter((v) => v.rollCall === 'present' || v.status === 'attended');

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => setViewEventModal(null)}>
            <div style={{ background: '#ffffff', borderRadius: 10, maxWidth: 560, width: '100%', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--navy, #1a237e)' }}>{evt.title}</h3>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                    {formatDateIST(evt.date)} · {getCategoryLabel(evt.eventType)} · {evt.venue}
                  </div>
                </div>
                <button type="button" onClick={() => setViewEventModal(null)} style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}>✕</button>
              </div>
              <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.86rem', color: '#334155' }}>
                <div style={{ paddingBottom: 10, borderBottom: '1px solid #e2e8f0' }}>
                  <strong>Squad Strength:</strong> {total} (SD {sd} · SW {sw})
                </div>

                {recList.length > 0 && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 4 }}>Recognition / Highlights</strong>
                    <div>{recList.join(' • ')}</div>
                  </div>
                )}

                {evt.dossier?.summary && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 4 }}>Summary</strong>
                    <p style={{ margin: 0, lineHeight: 1.55 }}>{evt.dossier.summary}</p>
                  </div>
                )}

                {(evt.dossier?.momentsLink || photos.length > 0) && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 6 }}>Moments</strong>
                    {photos.length > 0 && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: evt.dossier?.momentsLink ? 8 : 0 }}>
                        {photos.map((url, i) => (
                          <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                            <img src={url} alt={`Moment ${i + 1}`} style={{ width: 140, height: 96, objectFit: 'cover', borderRadius: 6, border: '1px solid #cbd5e1' }} />
                          </a>
                        ))}
                      </div>
                    )}
                    {evt.dossier?.momentsLink && (
                      <a href={evt.dossier.momentsLink} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--navy, #1a237e)', fontWeight: 600 }}>
                        Open Moments Link →
                      </a>
                    )}
                  </div>
                )}

                {attended.length > 0 && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 6 }}>Present Cadets ({attended.length})</strong>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                          <th style={{ padding: '6px 8px' }}>Reg. No.</th>
                          <th style={{ padding: '6px 8px' }}>Name</th>
                          <th style={{ padding: '6px 8px' }}>Role</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attended.map((v) => (
                          <tr key={v.cadetId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '6px 8px', fontFamily: 'monospace' }}>{v.regimentalNo || '—'}</td>
                            <td style={{ padding: '6px 8px', fontWeight: 500 }}>{v.name}</td>
                            <td style={{ padding: '6px 8px' }}>{v.rolePreference || v.assignedRole || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 6 }}>
                  <button type="button" className="btn-secondary" onClick={() => setViewEventModal(null)}>Close</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Modal: Confirm Delete Single Past Event ──────────────────────────── */}
      {deleteEventTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => !deletingEvent && setDeleteEventTarget(null)}>
          <div style={{ background: '#ffffff', borderRadius: 10, maxWidth: 420, width: '100%', boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#991b1b' }}>Delete Event</h3>
              <button type="button" disabled={deletingEvent} onClick={() => setDeleteEventTarget(null)} style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <p style={{ margin: '0 0 18px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Permanently delete <strong>{deleteEventTarget.title}</strong> ({formatDateIST(deleteEventTarget.date)})?
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" disabled={deletingEvent} onClick={() => setDeleteEventTarget(null)}>Cancel</button>
                <button type="button" disabled={deletingEvent} onClick={handleConfirmDeleteEvent} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>
                  {deletingEvent ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Confirm Delete Entire Year of Past Events ─────────────────── */}
      {deleteYearTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }} onClick={() => !deletingEvent && setDeleteYearTarget(null)}>
          <div style={{ background: '#ffffff', borderRadius: 10, maxWidth: 420, width: '100%', boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#991b1b' }}>Delete {deleteYearTarget} Records</h3>
              <button type="button" disabled={deletingEvent} onClick={() => setDeleteYearTarget(null)} style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <p style={{ margin: '0 0 18px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Remove all completed events from <strong>{deleteYearTarget}</strong>? This frees database space permanently and cannot be undone.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" disabled={deletingEvent} onClick={() => setDeleteYearTarget(null)}>Cancel</button>
                <button type="button" disabled={deletingEvent} onClick={handleConfirmDeleteYear} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}>
                  {deletingEvent ? 'Deleting…' : `Delete ${deleteYearTarget}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 5: EVENT SETTINGS (Annual Calendar Events CRUD)                   */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'settings' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.15rem', color: 'var(--navy, #1a237e)' }}>
                Event Settings
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                Manage annual and upcoming events across all 4 categories. Every event listed here appears on both the Admin and Cadet Event Calendars.
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => openAddCatalogModal('CEREMONIAL')}
            >
              + Add Event
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
            {EVENT_CATEGORIES.map((cat) => {
              const rows = catalogItems.filter((entry) => entry.category === cat.key);
              return (
                <div
                  key={cat.key}
                  className="card"
                  style={{ padding: 0, overflow: 'hidden', borderTop: `4px solid ${cat.dot}` }}
                >
                  <div style={{ padding: '12px 16px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{cat.label}</strong>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: cat.bg, color: cat.text }}>
                        {rows.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: '0.76rem', padding: '4px 10px' }}
                      onClick={() => openAddCatalogModal(cat.key)}
                    >
                      + Add
                    </button>
                  </div>

                  {rows.length === 0 ? (
                    <div style={{ padding: '20px 16px', fontSize: '0.84rem', color: '#94a3b8', textAlign: 'center' }}>
                      No events added in {cat.label} yet.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                      <thead>
                        <tr style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ textAlign: 'left', padding: '8px 14px', color: '#475569', fontWeight: 600 }}>Event</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', color: '#475569', fontWeight: 600, whiteSpace: 'nowrap' }}>Date</th>
                          <th style={{ textAlign: 'right', padding: '8px 14px', color: '#475569', fontWeight: 600, whiteSpace: 'nowrap' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((entry) => (
                          <tr key={entry._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '9px 14px', color: '#0f172a', fontWeight: 600 }}>
                              {entry.title}
                            </td>
                            <td style={{ padding: '9px 10px', color: '#475569', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                              {formatCatalogDateDisplay(entry)}
                            </td>
                            <td style={{ padding: '9px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <button
                                  type="button"
                                  onClick={() => openEditCatalogModal(entry)}
                                  title="Edit event"
                                  aria-label={`Edit ${entry.title}`}
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    background: '#ffffff',
                                    color: '#1e293b',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 20h9" />
                                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCatalogDeleteTarget(entry)}
                                  title="Delete event"
                                  aria-label={`Delete ${entry.title}`}
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 6,
                                    border: '1px solid #fecaca',
                                    background: '#ffffff',
                                    color: '#dc2626',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M3 6h18" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Modal: Add / Edit Event Calendar Entry ───────────────────────────── */}
      {catalogModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
          onClick={() => !catalogSaving && setCatalogModal(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 10,
              maxWidth: 460,
              width: '100%',
              boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--navy, #1a237e)' }}>
                {catalogModal.mode === 'edit' ? 'Edit Event' : 'Add Event'}
              </h3>
              <button
                type="button"
                disabled={catalogSaving}
                onClick={() => setCatalogModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveCatalogItem} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Category *</label>
                <select
                  className="form-select"
                  value={catalogForm.category}
                  onChange={(e) => setCatalogForm((prev) => ({ ...prev, category: e.target.value }))}
                  required
                >
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Event Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Convocation GOH"
                  value={catalogForm.title}
                  onChange={(e) => setCatalogForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Date *</label>
                <input
                  type="date"
                  className="form-input"
                  value={catalogForm.date}
                  onChange={(e) => setCatalogForm((prev) => ({ ...prev, date: e.target.value }))}
                  required
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', color: '#1e293b', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={catalogForm.repeatYearly}
                  onChange={(e) => setCatalogForm((prev) => ({ ...prev, repeatYearly: e.target.checked }))}
                />
                <span>Repeats every year on this date</span>
              </label>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Short Note (optional)</label>
                <textarea
                  rows={2}
                  className="form-input"
                  placeholder="Brief description shown on calendar click"
                  value={catalogForm.description}
                  onChange={(e) => setCatalogForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={catalogSaving}
                  onClick={() => setCatalogModal(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={catalogSaving}
                >
                  {catalogSaving ? 'Saving…' : catalogModal.mode === 'edit' ? 'Save Changes' : 'Add Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Confirm Delete Event Calendar Entry ───────────────────────── */}
      {catalogDeleteTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
          onClick={() => !catalogDeleting && setCatalogDeleteTarget(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 10,
              maxWidth: 420,
              width: '100%',
              boxShadow: '0 20px 35px rgba(15, 23, 42, 0.2)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#991b1b' }}>Delete Event</h3>
              <button
                type="button"
                disabled={catalogDeleting}
                onClick={() => setCatalogDeleteTarget(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <p style={{ margin: '0 0 18px', fontSize: '0.9rem', color: '#334155', lineHeight: 1.5 }}>
                Remove <strong>{catalogDeleteTarget.title}</strong> ({formatCatalogDateDisplay(catalogDeleteTarget)}) from Event Settings and both Event Calendars?
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={catalogDeleting}
                  onClick={() => setCatalogDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={catalogDeleting}
                  onClick={handleConfirmDeleteCatalog}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#dc2626',
                    color: '#ffffff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {catalogDeleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
