import { useState, useEffect, useCallback, useRef } from 'react';
import { eventsApi } from '../services/eventsApi';
import SharedEventCalendar from '../components/SharedEventCalendar';
import './CampAdminDashboardView.css';

const CLASSIFIED_EVENTS = [
  {
    key: 'NCC_DAY',
    name: 'NCC Day Annual Celebration',
    category: 'TRAINING_SPORTS',
    defaultDate: '2026-11-22',
    icon: '🎖️',
    desc: 'Annual sports, drill squad competitions (DST), military history quiz, alumni reception.',
  },
  {
    key: 'INDEPENDENCE_DAY',
    name: 'Independence Day Ceremonial Parade',
    category: 'CEREMONIAL',
    defaultDate: '2026-08-15',
    icon: '🇮🇳',
    desc: 'Ceremonial March Past, National Flag salute, Guard of Honour for Hon’ble Vice-Chancellor.',
  },
  {
    key: 'REPUBLIC_DAY',
    name: 'Republic Day Parade & Review',
    category: 'CEREMONIAL',
    defaultDate: '2027-01-26',
    icon: '🇮🇳',
    desc: 'Contingent review, ceremonial drill, university honors, and national salute.',
  },
  {
    key: 'CONVOCATION_GUARD',
    name: 'University Convocation Guard of Honour',
    category: 'PROTOCOL',
    defaultDate: '2026-04-10',
    icon: '⚔️',
    desc: 'VVIP protocol, Quarter Guard salute for Governor / Chancellor, academic procession pilot.',
  },
  {
    key: 'SWACHH_BHARAT',
    name: 'Swachh Bharat & Puneet Sagar Abhiyan',
    category: 'SSCD',
    defaultDate: '2026-10-02',
    icon: '🌱',
    desc: 'Campus lake and waterbody cleanup, plastic waste segregation, environmental rally.',
  },
  {
    key: 'BLOOD_DONATION',
    name: 'Mega Voluntary Blood Donation Camp',
    category: 'SSCD',
    defaultDate: '2026-09-12',
    icon: '🩸',
    desc: 'Voluntary blood donor mobilization with Silchar Medical College hospital.',
  },
  {
    key: 'FIRING_RANGE_DAY',
    name: '.22 Deluxe Rifle Range Firing Day',
    category: 'TRAINING_SPORTS',
    defaultDate: '2026-05-18',
    icon: '🎯',
    desc: 'Target grouping and application firing practice for Best Marksman trophy.',
  },
];

const PROMPT_CHIPS = [
  { id: 'ideation_sports', type: 'ideation', label: '⚡ Suggest Competitions & Sports (Job 1)' },
  { id: 'timeline_schedule', type: 'timeline', label: '📋 Generate Minute-by-Minute Schedule (Job 2)' },
  { id: 'duties_roster', type: 'duties', label: '🎯 Propose Squad Duty Roles (Job 2)' },
  { id: 'dress_turnout', type: 'duties', label: '📝 Turnout, Dress Code & Kit Instructions' },
];

export default function EventAdminDashboardView({ onBanner = () => {} }) {
  const [activeTab, setActiveTab] = useState('calendar'); // 'calendar' | 'ai_studio' | 'squad_roster' | 'dossier'
  const [calendarItems, setCalendarItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected event for squad roster or editing
  const [selectedEventId, setSelectedEventId] = useState('');

  // Tab 3 Dynamic Roles, Filter & Roll Call State
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleStrength, setNewRoleStrength] = useState(10);
  const [reportingTimeInput, setReportingTimeInput] = useState('');

  // AI Strategy Studio State
  const [selectedEventKey, setSelectedEventKey] = useState('NCC_DAY');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [customPrompt, setCustomPrompt] = useState('');

  // AI Chat Deck State (E-Commerce style interactive bot)
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const chatScrollRef = useRef(null);

  // Event Form State (Draft & Notice)
  const [eventForm, setEventForm] = useState({
    title: 'NCC Day Annual Celebration & Platoon Competitions',
    eventType: 'TRAINING_SPORTS',
    date: new Date().toISOString().slice(0, 10),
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
      const [calRes, eventsRes] = await Promise.all([
        eventsApi.getCalendar(),
        eventsApi.getInstitutionalEvents({ status: 'all' }),
      ]);
      setCalendarItems(calRes.data || []);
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
      const currentEvt = CLASSIFIED_EVENTS.find((e) => e.key === selectedEventKey);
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
    const currentEvt = CLASSIFIED_EVENTS.find((e) => e.key === selectedEventKey);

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
    onBanner('success', 'Plan applied to Official Event Notice Form on the left!');
  };

  // Initialize or Reset AI Chat when event is selected
  const initChatForEvent = useCallback((eventKey, showToast = false) => {
    const evt = CLASSIFIED_EVENTS.find((e) => e.key === eventKey) || CLASSIFIED_EVENTS[0];
    setAiLoading(false);
    setChatInput('');
    setCustomPrompt('');
    setShowCustomInput(false);
    setAiResult(null);
    setChatMessages([
      {
        id: 'msg-init-' + Date.now(),
        sender: 'ai',
        title: `Planning: ${evt.name}`,
        text: `Jai Hind, Admin! 🇮🇳\n\nYou have selected **${evt.name}** (${evt.category}).\n\nI am Sarthi AI, your event planning assistant. What would you like to brainstorm or structure for this event?`,
        options: [
          { label: '🎯 Suggest Creative Activities', action: 'ideation' },
          { label: '👥 Plan Squad Roles & Workload', action: 'duties' },
          { label: '⏱️ Structure Event Timeline', action: 'timeline' },
          { label: '📋 Turnout & Kit Directive', action: 'turnout' },
          { label: '❓ Other / Ask Custom Question', action: 'other' },
        ],
      },
    ]);
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = 0;
    }
    if (showToast) {
      onBanner('info', 'Sarthi AI chat session reset to initial state.');
    }
  }, [onBanner]);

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
    const evt = CLASSIFIED_EVENTS.find((e) => e.key === key);
    if (evt) {
      setEventForm((prev) => ({
        ...prev,
        title: `${evt.name} 2026`,
        eventType: evt.category,
      }));
    }
  };

  // Handle AI Chat Option Selection
  const handleChatOptionClick = async (opt) => {
    if (opt.action === 'other') {
      setShowCustomInput(true);
      return;
    }

    if (opt.action === 'apply') {
      handleApplyAIToDraft(opt.payload);
      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-confirm-' + Date.now(),
          sender: 'ai',
          text: '✅ Applied! All recommended details are populated into the Event Notice Form on the left. You can review them and click "Save Event Draft" or "Publish Notice".',
          options: [
            { label: '🔄 Plan Another Aspect', action: 'restart' },
            { label: '❓ Ask Custom Question', action: 'other' },
          ],
        },
      ]);
      return;
    }

    if (opt.action === 'restart') {
      initChatForEvent(selectedEventKey);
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
      const currentEvt = CLASSIFIED_EVENTS.find((e) => e.key === selectedEventKey);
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
        replyText = `🎯 **Suggested Activities & Competitions:**\n${comps.map((c) => `• ${c}`).join('\n')}\n\n💡 **Innovative Engagement Ideas:**\n${ideas.map((i) => `• ${i}`).join('\n')}\n\n👥 **Estimated Cadet Strength:** ${res.recommendations?.estimatedCadetStrength || '50-70 Cadets'}`;
      } else if (opt.action === 'duties') {
        const duties = res.dutyAppointments || [];
        replyText = `👥 **Recommended Squad Roles & Workload Division:**\n${duties.map((d) => `• ${d}`).join('\n')}\n\n👔 **Dress Code Directive:** ${res.dressCode || 'Standard'}\n🎒 **Kit Requirement:** ${res.kitInstructions || 'Standard'}`;
      } else if (opt.action === 'timeline') {
        const sched = res.schedule || [];
        replyText = `⏱️ **Minute-by-Minute Operational Timeline:**\n${sched.map((s) => `• ${s}`).join('\n')}\n\n🛡️ **Contingency Plan:** ${res.contingencyPlan || 'Standard university indoor venue fallback.'}`;
      } else {
        replyText = `📋 **Turnout & Welfare Directive:**\n\n👔 **Dress Code:** ${res.dressCode || 'Uniform No. 1'}\n\n🎒 **Kit Accessories:** ${res.kitInstructions || 'Water bottle, polished gear'}\n\n☕ **Refreshments Plan:** ${res.refreshmentsPlan || 'Official refreshments arranged.'}`;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-reply-' + Date.now(),
          sender: 'ai',
          text: replyText,
          options: [
            { label: '📥 Apply This Plan to Notice Form', action: 'apply', payload: res },
            { label: '🔄 Plan Another Aspect', action: 'restart' },
            { label: '❓ Other / Ask Custom Question', action: 'other' },
          ],
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-err-' + Date.now(),
          sender: 'ai',
          text: `⚠️ Could not generate plan: ${err.message}. Please try another option.`,
          options: [{ label: '🔄 Try Again', action: 'restart' }],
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
      const currentEvt = CLASSIFIED_EVENTS.find((e) => e.key === selectedEventKey);
      const res = await eventsApi.generateAIEventPlan({
        eventKey: selectedEventKey,
        eventName: currentEvt?.name || selectedEventKey,
        promptType: 'comprehensive',
        customPrompt: query,
        currentPlan: aiResult || undefined,
      });

      setAiResult(res);

      const segmentsText = Array.isArray(res.taskSegments) && res.taskSegments.length > 0
        ? `\n\n👥 **Task Segments & SPOCs:**\n${res.taskSegments.map(s => `• ${s.segmentName} — Lead: ${s.leadRole} (${s.volunteerCount || 4} volunteers)`).join('\n')}`
        : '';
      const logisticsText = Array.isArray(res.logisticsItems) && res.logisticsItems.length > 0
        ? `\n\n📦 **External Items & Logistics:** ${res.logisticsItems.join(', ')}`
        : '';

      const replyText = res.replySummary
        ? `${res.replySummary}${segmentsText}${logisticsText}`
        : `💡 **Custom Recommendation for "${query}":**\n\n• Tailored for ${currentEvt?.name}: Scheduled at ${res.timeline?.[0] || 'morning'} with backup venue ready.\n• **Recommended Duty Force:** ${res.dutyAppointments?.slice(0, 4).join(', ') || 'Core Pilot Squad'}\n• **Turnout:** ${res.dressCode || 'Uniform No. 1'}${segmentsText}${logisticsText}`;

      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-custom-' + Date.now(),
          sender: 'ai',
          text: replyText,
          options: [
            { label: '📥 Apply This Plan to Notice Form', action: 'apply', payload: res },
            { label: '🔄 Plan Another Aspect', action: 'restart' },
            { label: '❓ Ask Another Question', action: 'other' },
          ],
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: 'ai-err-' + Date.now(),
          sender: 'ai',
          text: `⚠️ Error processing custom query: ${err.message}`,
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

  // Tab 3: Roll Call Toggle: 'none' -> 'present' -> 'absent' -> 'none'
  const handleToggleRollCall = async (cadetId, currentRollCall) => {
    if (!currentEvent) return;
    let nextRollCall = 'present';
    if (currentRollCall === 'present') nextRollCall = 'absent';
    else if (currentRollCall === 'absent') nextRollCall = 'none';

    try {
      const records = [{
        cadetId,
        rollCall: nextRollCall,
        status: nextRollCall === 'present' ? 'attended' : nextRollCall === 'absent' ? 'absent' : 'confirmed',
      }];
      await eventsApi.markEventAttendance(currentEvent._id, records);
      onBanner('success', `Roll call marked: ${nextRollCall.toUpperCase()}`);
      loadData();
    } catch (err) {
      onBanner('error', err.message);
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
              Sarthi AI
            </button>
            <button
              type="button"
              className={`btn-event-quick-tab ${activeTab === 'squad_roster' ? 'active' : ''}`}
              onClick={() => setActiveTab('squad_roster')}
            >
              Manage Squad Roster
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
          📅 Event Calendar &amp; Schedule
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'ai_studio' ? ' active' : ''}`}
          onClick={() => setActiveTab('ai_studio')}
        >
          🤖 Sarthi AI
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'squad_roster' ? ' active' : ''}`}
          onClick={() => setActiveTab('squad_roster')}
        >
          👥 Squad Roster &amp; Nominal Roll
        </button>

        <button
          className={`camp-tab-btn${activeTab === 'dossier' ? ' active' : ''}`}
          onClick={() => setActiveTab('dossier')}
        >
          📜 Event Archive &amp; Reports
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: EVENT CALENDAR & SCHEDULE                                      */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'calendar' && (
        <div>
          <SharedEventCalendar
            items={calendarItems}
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
      {/* TAB 2: EVENT AI STUDIO (2-COLUMN ARCHITECTURE)                        */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'ai_studio' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 1fr) minmax(360px, 1.15fr)', gap: 20, alignItems: 'start' }}>
          {/* ───────────────────────────────────────────────────────────────── */}
          {/* LEFT COLUMN: Event Dropdown + Event Publish Point                 */}
          {/* ───────────────────────────────────────────────────────────────── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Event Selection Dropdown Categorized */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '16px 18px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <label style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--navy, #1a237e)', display: 'block', marginBottom: 6 }}>
                📋 Select Event to Plan &amp; Publish:
              </label>
              <select
                className="form-select"
                style={{ width: '100%', fontSize: '0.88rem', padding: '9px 12px', fontWeight: 600, border: '1.5px solid #cbd5e1', borderRadius: 8 }}
                value={selectedEventKey}
                onChange={(e) => handleSelectEventForPlanning(e.target.value)}
              >
                <optgroup label="🎖️ Ceremonial &amp; National Days">
                  {CLASSIFIED_EVENTS.filter((e) => e.category === 'CEREMONIAL').map((e) => (
                    <option key={e.key} value={e.key}>
                      {e.icon} {e.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🤝 Social Service &amp; Community (SSCD)">
                  {CLASSIFIED_EVENTS.filter((e) => e.category === 'SSCD').map((e) => (
                    <option key={e.key} value={e.key}>
                      {e.icon} {e.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🏅 Training, Sports &amp; Firing">
                  {CLASSIFIED_EVENTS.filter((e) => e.category === 'TRAINING_SPORTS').map((e) => (
                    <option key={e.key} value={e.key}>
                      {e.icon} {e.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🏛️ University Protocol &amp; Honours">
                  {CLASSIFIED_EVENTS.filter((e) => e.category === 'PROTOCOL').map((e) => (
                    <option key={e.key} value={e.key}>
                      {e.icon} {e.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Event Publish Point (Notice Formulation Form) */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '18px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: 0 }}>
                  Event Publish Point
                </h3>
              </div>

              <form onSubmit={handleSaveDraft}>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Event Title *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.title}
                    onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Category</label>
                    <select
                      className="form-select"
                      value={eventForm.eventType}
                      onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}
                    >
                      <option value="CEREMONIAL">Ceremonial</option>
                      <option value="PROTOCOL">Protocol Guard</option>
                      <option value="SSCD">Social Service (SSCD)</option>
                      <option value="TRAINING_SPORTS">Training &amp; Sports</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Event Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Venue *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.venue}
                    onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Dress / Turnout *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.dressCode}
                    onChange={(e) => setEventForm({ ...eventForm, dressCode: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Kit Instructions</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.kitInstructions}
                    onChange={(e) => setEventForm({ ...eventForm, kitInstructions: e.target.value })}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Refreshments &amp; Logistics Note</label>
                  <input
                    type="text"
                    className="form-input"
                    value={eventForm.refreshmentsPlan}
                    onChange={(e) => setEventForm({ ...eventForm, refreshmentsPlan: e.target.value })}
                  />
                </div>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.82rem',
                    color: '#1e293b',
                    marginTop: 8,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyEventByEmail}
                    onChange={(e) => setNotifyEventByEmail(e.target.checked)}
                  />
                  <span>Also notify all active cadets by email (BCC)</span>
                </label>

                <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                  <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={savingDraft}>
                    {savingDraft ? 'Publishing…' : 'Publish Event Notice'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* ───────────────────────────────────────────────────────────────── */}
          {/* RIGHT COLUMN: AI-Assistant Deck (E-Commerce Chat Style)          */}
          {/* ───────────────────────────────────────────────────────────────── */}
          <div
            style={{
              background: '#ffffff',
              border: '1.5px solid #cbd5e1',
              borderRadius: 12,
              display: 'flex',
              flexDirection: 'column',
              height: '740px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
              overflow: 'hidden',
            }}
          >
            {/* Chat Deck Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, var(--navy, #1a237e) 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.4rem' }}>🤖</span>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700 }}>Sarthi AI</div>
                  <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                    Event Planning Mode • Active for {CLASSIFIED_EVENTS.find((e) => e.key === selectedEventKey)?.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  fontSize: '0.72rem',
                  padding: '5px 12px',
                  background: 'rgba(255,255,255,0.18)',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.35)',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  transition: 'all 0.15s ease',
                }}
                onClick={() => initChatForEvent(selectedEventKey, true)}
                title="Clear conversation and reset Sarthi AI suggestions"
              >
                🔄 Reset Chat
              </button>
            </div>

            {/* Chat Messages Body */}
            <div
              ref={chatScrollRef}
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '16px',
                background: '#f8fafc',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              {chatMessages.map((msg) => {
                const isAI = msg.sender === 'ai';
                return (
                  <div
                    key={msg.id}
                    style={{
                      alignSelf: isAI ? 'flex-start' : 'flex-end',
                      maxWidth: '88%',
                    }}
                  >
                    <div
                      style={{
                        background: isAI ? '#ffffff' : 'var(--navy, #1a237e)',
                        color: isAI ? '#1e293b' : '#ffffff',
                        border: isAI ? '1px solid #e2e8f0' : 'none',
                        borderRadius: isAI ? '12px 12px 12px 2px' : '12px 12px 2px 12px',
                        padding: '12px 16px',
                        fontSize: '0.85rem',
                        lineHeight: 1.55,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {msg.title && (
                        <div style={{ fontWeight: 700, color: 'var(--navy, #1a237e)', marginBottom: 6, fontSize: '0.88rem' }}>
                          {msg.title}
                        </div>
                      )}
                      {msg.text}
                    </div>

                    {/* Interactive Suggestion Pills / Option Buttons */}
                    {msg.options && msg.options.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {msg.options.map((opt, oi) => {
                          const isApply = opt.action === 'apply';
                          return (
                            <button
                              key={oi}
                              type="button"
                              disabled={aiLoading}
                              style={{
                                background: isApply ? '#166534' : '#ffffff',
                                color: isApply ? '#ffffff' : '#1e3a8a',
                                border: isApply ? '1px solid #15803d' : '1px solid #bfdbfe',
                                borderRadius: 20,
                                padding: '6px 12px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              }}
                              onClick={() => handleChatOptionClick(opt)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {aiLoading && (
                <div style={{ alignSelf: 'flex-start', maxWidth: '85%' }}>
                  <div
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px 12px 12px 2px',
                      padding: '10px 16px',
                      fontSize: '0.82rem',
                      color: '#64748b',
                    }}
                  >
                    🤖 Thinking &amp; structuring military-grade plan…
                  </div>
                </div>
              )}
            </div>

            {/* Chat Input Deck (Manual query when admin chooses 'Other') */}
            {showCustomInput && (
              <form
                onSubmit={handleSendCustomChat}
                style={{
                  padding: '10px 14px',
                  background: '#ffffff',
                  borderTop: '1px solid #e2e8f0',
                  display: 'flex',
                  gap: 8,
                }}
              >
                <input
                  type="text"
                  className="form-input"
                  style={{ flex: 1, fontSize: '0.82rem' }}
                  placeholder="Type your custom question or requirement about this event…"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.82rem' }} disabled={aiLoading || !chatInput.trim()}>
                  Send ➤
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: SQUAD ROSTER & NOMINAL ROLL                                    */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'squad_roster' && (
        <div>
          {/* Event Selector */}
          <div className="camp-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                Select Active Event:
              </label>
              <select
                className="camp-select-filter"
                style={{ minWidth: 300 }}
                value={selectedEventId}
                onChange={(e) => { setSelectedEventId(e.target.value); setSelectedRoleFilter('ALL'); }}
                disabled={activeEvents.length === 0}
              >
                {activeEvents.length === 0 ? (
                  <option value="">None (No active event to conduct)</option>
                ) : (
                  <>
                    <option value="">-- Select Active Event --</option>
                    {activeEvents.map((evt) => (
                      <option key={evt._id} value={evt._id}>
                        {evt.title} — {new Date(evt.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
              <button type="button" className="btn-secondary" onClick={handlePrintNominalRoll}>
                🖨️ Print Cadet List (PDF)
              </button>
            </div>
          </div>

          {!currentEvent ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">👥</div>
              <div className="camp-empty-text">
                {activeEvents.length === 0
                  ? 'No Active Event to Conduct'
                  : 'Please Select an Active Event'}
              </div>
              <div className="camp-empty-sub">
                {activeEvents.length === 0
                  ? 'There are no active events right now. Go to Sarthi AI tab to plan and publish an event first.'
                  : 'Choose an active event from the dropdown above to manage squad roster & roll call.'}
              </div>
            </div>
          ) : (
            <div>
              {/* ── Section A: Event Details ───────────────────────────────── */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '14px 18px',
                  marginBottom: 16,
                }}
              >
                <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                  📌 Event Details
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 20px', fontSize: '0.82rem', color: '#475569' }}>
                  <div><strong>Event:</strong> {currentEvent.title}</div>
                  <div><strong>Date:</strong> {new Date(currentEvent.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                  <div><strong>Venue:</strong> {currentEvent.venue}</div>
                  <div><strong>Dress Code:</strong> {currentEvent.dressCode || 'Not specified'}</div>
                  <div>
                    <strong>Reporting Time:</strong>{' '}
                    {currentEvent.reportingTime
                      ? <span style={{ color: '#16a34a', fontWeight: 700 }}>{currentEvent.reportingTime}</span>
                      : <span style={{ color: '#dc2626', fontStyle: 'italic' }}>Not decided yet</span>
                    }
                  </div>
                </div>
              </div>

              {/* ── Section B: Create Event Roles & Needed Cadets ──────────── */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '14px 18px',
                  marginBottom: 16,
                }}
              >
                <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                  ➕ Event Roles &amp; Needed Cadets
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  <input
                    type="text"
                    placeholder="Role name (e.g. Guard of Honour)"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    style={{ flex: '1 1 200px', padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: '0.82rem' }}
                  />
                  <input
                    type="number"
                    min="1"
                    max="100"
                    placeholder="Needed"
                    value={newRoleStrength}
                    onChange={(e) => setNewRoleStrength(e.target.value)}
                    style={{ width: 80, padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: '0.82rem', textAlign: 'center' }}
                  />
                  <button type="button" className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.82rem' }} onClick={handleAddCustomRole}>
                    + Add Role
                  </button>
                </div>

                {/* Existing Roles List */}
                {(currentEvent.roleQuotas || []).length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic', padding: '8px 0' }}>
                    No roles created yet. Add required roles above so cadets can vote.
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(currentEvent.roleQuotas || []).map((rq) => {
                      const votedCount = (currentEvent.volunteers || []).filter(
                        (v) => v.rolePreference === rq.roleName || v.assignedRole === rq.roleName
                      ).length;
                      const confirmedCount = (currentEvent.volunteers || []).filter(
                        (v) => (v.rolePreference === rq.roleName || v.assignedRole === rq.roleName) && (v.status === 'confirmed' || v.status === 'nominated')
                      ).length;
                      const isSurplus = votedCount > rq.neededStrength;
                      const isDeficit = votedCount < rq.neededStrength;

                      return (
                        <div
                          key={rq.roleName}
                          style={{
                            background: selectedRoleFilter === rq.roleName ? '#eff6ff' : '#f8fafc',
                            border: selectedRoleFilter === rq.roleName ? '2px solid #2563eb' : '1px solid #e2e8f0',
                            borderRadius: 6,
                            padding: '8px 12px',
                            minWidth: 180,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                          onClick={() => setSelectedRoleFilter(selectedRoleFilter === rq.roleName ? 'ALL' : rq.roleName)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>{rq.roleName}</span>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleRemoveRole(rq.roleName); }}
                              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.85rem', padding: '0 2px' }}
                              title="Remove this role"
                            >
                              ✕
                            </button>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 3 }}>
                            Needed: <strong>{rq.neededStrength}</strong> • Voted: <strong style={{ color: isSurplus ? '#16a34a' : isDeficit ? '#dc2626' : '#1e293b' }}>{votedCount}</strong> • Confirmed: <strong style={{ color: '#2563eb' }}>{confirmedCount}</strong>
                          </div>
                          <div style={{ fontSize: '0.68rem', marginTop: 2, fontWeight: 600, color: isSurplus ? '#16a34a' : isDeficit ? '#dc2626' : '#64748b' }}>
                            {isSurplus ? `🟢 Surplus (+${votedCount - rq.neededStrength})` : isDeficit ? `🔴 Shortage (-${rq.neededStrength - votedCount})` : '🟢 Quota Met'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Section C: Role Filter Strip (Row-wise) ──────────────── */}
              {(currentEvent.roleQuotas || []).length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>View by Role:</span>
                  <button
                    type="button"
                    className={`category-pill${selectedRoleFilter === 'ALL' ? ' active' : ''}`}
                    style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: 4, cursor: 'pointer' }}
                    onClick={() => setSelectedRoleFilter('ALL')}
                  >
                    All Cadets ({(currentEvent.volunteers || []).length})
                  </button>
                  {(currentEvent.roleQuotas || []).map((rq) => {
                    const count = (currentEvent.volunteers || []).filter(
                      (v) => v.rolePreference === rq.roleName || v.assignedRole === rq.roleName
                    ).length;
                    return (
                      <button
                        key={rq.roleName}
                        type="button"
                        className={`category-pill${selectedRoleFilter === rq.roleName ? ' active' : ''}`}
                        style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: 4, cursor: 'pointer' }}
                        onClick={() => setSelectedRoleFilter(selectedRoleFilter === rq.roleName ? 'ALL' : rq.roleName)}
                      >
                        {rq.roleName} ({count}/{rq.neededStrength})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ── Section D: Cadet List & Roll Call Table ───────────────── */}
              {(() => {
                const volunteers = currentEvent.volunteers || [];
                const filtered = selectedRoleFilter === 'ALL'
                  ? volunteers
                  : volunteers.filter((v) => v.rolePreference === selectedRoleFilter || v.assignedRole === selectedRoleFilter);

                return filtered.length === 0 ? (
                  <div className="camp-empty-state">
                    <div className="camp-empty-icon">📝</div>
                    <div className="camp-empty-text">
                      {volunteers.length === 0 ? 'No cadet votes yet' : `No cadets voted for "${selectedRoleFilter}"`}
                    </div>
                    <div className="camp-empty-sub">
                      {currentEvent.status === 'draft'
                        ? 'Publish the event notice first so cadets can see the roles and vote.'
                        : 'Cadets will appear here once they vote for their preferred role.'}
                    </div>
                  </div>
                ) : (
                  <div className="camp-table-wrapper">
                    <table className="camp-table">
                      <thead>
                        <tr>
                          <th>S.No</th>
                          <th>Cadet Name</th>
                          <th>Year</th>
                          <th>Rank</th>
                          <th>Attd %</th>
                          <th>Voted Role</th>
                          <th>Status</th>
                          <th>Roll Call</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((vol, idx) => (
                          <tr key={vol.cadetId}>
                            <td>{idx + 1}</td>
                            <td><strong>{vol.name}</strong></td>
                            <td>{vol.year || '-'}</td>
                            <td>{vol.rank}</td>
                            <td>
                              <span style={{ fontWeight: 700, color: (vol.attendancePercent || 0) >= 75 ? '#16a34a' : '#dc2626' }}>
                                {vol.attendancePercent || 0}%
                              </span>
                            </td>
                            <td style={{ fontSize: '0.78rem' }}>{vol.rolePreference || vol.assignedRole || '-'}</td>
                            <td>
                              <button
                                type="button"
                                className={vol.status === 'confirmed' || vol.status === 'nominated' ? 'btn-primary' : 'btn-secondary'}
                                style={{ fontSize: '0.72rem', padding: '3px 10px' }}
                                onClick={() => handleToggleConfirmStatus(vol.cadetId, vol.status)}
                              >
                                {vol.status === 'confirmed' || vol.status === 'nominated' ? '✅ Confirmed' : vol.status === 'rejected' ? '✕ Rejected' : '⏳ Pending'}
                              </button>
                            </td>
                            <td>
                              <button
                                type="button"
                                className={
                                  (vol.rollCall || 'none') === 'present' ? 'btn-primary'
                                  : (vol.rollCall || 'none') === 'absent' ? 'btn-secondary'
                                  : 'btn-secondary'
                                }
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '3px 10px',
                                  ...(vol.rollCall === 'present' ? { background: '#16a34a', borderColor: '#16a34a' } : {}),
                                  ...(vol.rollCall === 'absent' ? { background: '#dc2626', borderColor: '#dc2626', color: '#fff' } : {}),
                                }}
                                onClick={() => handleToggleRollCall(vol.cadetId, vol.rollCall || 'none')}
                              >
                                {(vol.rollCall || 'none') === 'present' ? '✅ Present' : (vol.rollCall || 'none') === 'absent' ? '❌ Absent' : '— None'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {/* ── Section E: Set Reporting Time & Notify ────────────────── */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '12px 18px',
                  marginTop: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy, #1a237e)' }}>
                  ⏰ Set Reporting Time:
                </span>
                <input
                  type="text"
                  placeholder="e.g. 06:45 AM"
                  value={reportingTimeInput}
                  onChange={(e) => setReportingTimeInput(e.target.value)}
                  style={{ padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: '0.82rem', width: 130 }}
                />
                <button type="button" className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.82rem' }} onClick={handleSaveReportingTime}>
                  📢 Save &amp; Notify Selected Cadets
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* TAB 4: EVENT DOSSIER & NAAC SHOWCASE ARCHIVE                          */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'dossier' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--navy, #1a237e)', margin: 0 }}>
                📜 Institutional Event Dossiers &amp; NAAC Archive
              </h2>
              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '2px 0 0' }}>
                Verified institutional memory of completed events, turnout figures, and quantitative social outreach metrics for university audits.
              </p>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="camp-empty-state">
              <div className="camp-empty-icon">📁</div>
              <div className="camp-empty-text">No event dossiers created yet</div>
              <div className="camp-empty-sub">Completed events will be permanently showcased here.</div>
            </div>
          ) : (
            <div className="camp-cards-list">
              {events.map((evt) => (
                <div key={evt._id} className="camp-notice-card">
                  <div className="camp-card-top">
                    <span className="badge badge-purple">{evt.eventType}</span>
                    <span className="badge badge-green">
                      {evt.status === 'completed' ? '✅ Completed & Verified' : evt.status.toUpperCase()}
                    </span>
                  </div>

                  <h3 className="camp-card-title">{evt.title}</h3>

                  <div className="camp-card-meta">
                    <div className="camp-meta-row">
                      <span>📍</span>
                      <strong>{evt.venue}</strong>
                    </div>
                    <div className="camp-meta-row">
                      <span>📅</span>
                      <span>{new Date(evt.date).toLocaleDateString()} at {evt.reportingTime}</span>
                    </div>
                    <div className="camp-meta-row">
                      <span>👥</span>
                      <span>
                        Total Volunteers: <strong>{(evt.volunteers || []).length}</strong> (SD + SW)
                      </span>
                    </div>
                  </div>

                  {evt.dressCode && (
                    <div style={{ fontSize: '0.78rem', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: 4 }}>
                      👔 <strong>Dress:</strong> {evt.dressCode}
                    </div>
                  )}

                  <div className="camp-card-actions" style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: '100%', justifyContent: 'center' }}
                      onClick={() => {
                        setSelectedEventId(evt._id);
                        setActiveTab('squad_roster');
                      }}
                    >
                      👁️ View Squad Nominal Roll &amp; Attendance
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
