const App = {
    utils: {
        escapeHTML(str) {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }
    },

    state: {
        currentView: 'dashboard',
        requests: [], 
        operators: [],
        localities: [],
        neighborhoods: [],
        institutionTypes: [],
        eventTypes: [],
        resources: {
            sillas: 1500, mesas: 100, tarimas_30: 20, tarimas_60: 10,
            con_plataforma: 20, escenario: 2, vallas: 100, atril: 3,
            palco: 1, baños: 10, stands: 40, mojones: 50, parlantes: 20,
            microfonos: 15, proyector: 2
        },
        activeTab: 'corralon',
        editingId: null,
        searchQuery: '',
        tempRequest: {
            eventName: '', eventDate: '', startTime: '', endTime: '',
            location: '', suburb: '', address: '', eventType: '',
            instType: '',
            resources: {
                sillas: 0, mesas: 0, mojones: 0, t30: 0, t60: 0, plataforma: 0,
                vallas: 0, escenario: '', banos: 0, operador: '', parlantes: 0,
                microfonos: 0, proyector: ''
            }
        },
        session: null
    },

    supabase: null,

    init() {
        this.initSupabase();
        this.initAuth();
        this.cacheDOM();
        this.bindEvents();
        console.log('App initialized');
    },

    initSupabase() {
        const URL = 'https://wtyhqojfosqczfiymtfi.supabase.co';
        const KEY = 'sb_publishable_zVsWHe7LqQWDq4i0X4L-Hg_ImDL5_94';
        if (typeof window.supabase === 'undefined') return;
        this.supabase = window.supabase.createClient(URL, KEY);
    },

    async initAuth() {
        if (!this.supabase) return;
        
        // Check initial session
        const { data: { session } } = await this.supabase.auth.getSession();
        this.handleAuthStateChange(session);

        // Listen for changes
        this.supabase.auth.onAuthStateChange((_event, session) => {
            this.handleAuthStateChange(session);
        });
    },

    async handleAuthStateChange(session) {
        this.state.session = session;
        const loginScreen = document.getElementById('login-screen');
        const appContainer = document.getElementById('app-container');

        if (session) {
            // Check if user is authorized
            const isAuthorized = await this.checkUserAuthorization(session.user.email);
            if (!isAuthorized) {
                this.toast('Acceso denegado: Usuario no autorizado.', 'error');
                await this.signOut();
                return;
            }

            loginScreen.style.display = 'none';
            appContainer.style.display = 'flex';
            this.loadData();
            this.handleRouting();
        } else {
            loginScreen.style.display = 'flex';
            appContainer.style.display = 'none';
            this.nodes.viewContainer.innerHTML = '';
        }
    },

    async checkUserAuthorization(email) {
        if (!this.supabase) return false;
        try {
            const { data, error } = await this.supabase
                .from('authorized_users')
                .select('email')
                .eq('email', email)
                .maybeSingle();
            
            return !!data;
        } catch (err) {
            return false;
        }
    },

    async signInWithGoogle() {
        try {
            const { error } = await this.supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: window.location.origin + window.location.pathname
                }
            });
            if (error) throw error;
        } catch (err) {
            this.toast('Error al iniciar sesión: ' + err.message, 'error');
        }
    },

    async signOut() {
        try {
            const { error } = await this.supabase.auth.signOut();
            if (error) throw error;
            window.location.hash = 'dashboard';
        } catch (err) {
            this.toast('Error al cerrar sesión', 'error');
        }
    },

    cacheDOM() {
        this.nodes = { viewContainer: document.getElementById('app-view') };
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.handleRouting());
    },

    async loadData() {
        this.showLoading();
        try {
            const [reqs, ops, locs, neighs, insts, evts] = await Promise.all([
                this.supabase.from('requests').select('*'),
                this.supabase.from('operators').select('*').order('name'),
                this.supabase.from('localities').select('*').order('name'),
                this.supabase.from('neighborhoods').select('*').order('name'),
                this.supabase.from('institution_types').select('*').order('name'),
                this.supabase.from('event_types').select('*').order('name')
            ]);
            this.state.requests = reqs.data || [];
            this.state.operators = ops.data || [];
            this.state.localities = locs.data || [];
            this.state.neighborhoods = neighs.data || [];
            this.state.institutionTypes = insts.data || [];
            this.state.eventTypes = evts.data || [];
            this.loadDraft();
            this.render();
        } catch (err) { this.render(); }
    },

    toast(message, type = 'success') {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            document.body.appendChild(container);
        }
        const t = document.createElement('div');
        t.className = `toast ${type}`;
        t.innerHTML = `<i data-lucide="${type === 'success' ? 'check' : 'alert-circle'}"></i> <span>${message}</span>`;
        container.appendChild(t);
        lucide.createIcons();
        setTimeout(() => { t.classList.add('fade-out'); setTimeout(() => t.remove(), 300); }, 3000);
    },

    saveDraft() {
        localStorage.setItem('ceremonial_draft', JSON.stringify({
            tempRequest: this.state.tempRequest,
            activeTab: this.state.activeTab,
            editingId: this.state.editingId
        }));
    },

    loadDraft() {
        const draft = localStorage.getItem('ceremonial_draft');
        if (draft) {
            const data = JSON.parse(draft);
            if (data.tempRequest && data.tempRequest.eventName) {
                this.state.tempRequest = data.tempRequest;
                this.state.activeTab = data.activeTab;
                this.state.editingId = data.editingId;
            }
        }
    },

    clearDraft() {
        localStorage.removeItem('ceremonial_draft');
    },

    showLoading() {
        const c = this.nodes.viewContainer;
        if (c) c.innerHTML = '<div style="padding:40px"><div class="skeleton" style="height:200px"></div></div>';
    },

    handleSearch(query) {
        this.state.searchQuery = query;
        this.render();
    },

    handleRouting() {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        this.state.currentView = hash;
        this.state.searchQuery = '';
        this.render();
    },

    resetTempRequest() {
        this.state.editingId = null;
        this.state.activeTab = 'corralon';
        this.state.tempRequest = {
            eventName: '', eventDate: '', startTime: '', endTime: '',
            location: '', suburb: '', address: '', eventType: 'Acto Oficial',
            instType: 'Bien Público',
            resources: {
                sillas: 0, mesas: 0, mojones: 0, t30: 0, t60: 0, plataforma: 0,
                vallas: 0, escenario: '', banos: 0, operador: '', parlantes: 0,
                microfonos: 0, proyector: ''
            }
        };
        this.clearDraft();
    },

    render() {
        const view = this.state.currentView;
        let content = '';
        if (view === 'new-request' && !this.state.activeTab) {
            this.state.activeTab = 'corralon';
        }
        switch (view) {
            case 'dashboard': content = this.views.dashboard(); break;
            case 'new-request': content = this.views.newRequest(); break;
            case 'requests': content = this.views.requestList(); break;
            case 'resources': content = this.views.resources(); break;
            case 'settings': content = this.views.settings(); break;
            case 'operators-config': content = this.views.operatorManagement(); break;
            case 'localities-config': content = this.views.localityManagement(); break;
            case 'neighborhoods-config': content = this.views.neighborhoodManagement(); break;
            case 'institutions-config': content = this.views.institutionTypeManagement(); break;
            case 'events-config': content = this.views.eventTypeManagement(); break;
            default: content = `<h1>404 - No Encontrado</h1>`;
        }
        this.nodes.viewContainer.innerHTML = content;
        lucide.createIcons();
        this.updateNav();
        if (view === 'dashboard') this.renderDailyList();
    },

    updateNav() {
        const view = this.state.currentView;
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        
        const viewsMapping = {
            'dashboard': 'nav-dashboard',
            'new-request': 'nav-new-request',
            'requests': 'nav-requests',
            'resources': 'nav-resources',
            'settings': 'nav-settings',
            'operators-config': 'nav-settings',
            'localities-config': 'nav-settings',
            'neighborhoods-config': 'nav-settings',
            'institutions-config': 'nav-settings',
            'events-config': 'nav-settings'
        };

        const activeId = viewsMapping[view];
        if (activeId) {
            document.getElementById(activeId)?.classList.add('active');
        }
    },

    views: {
        dashboard: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; justify-content: space-between; align-items: flex-start;">
                <div>
                    <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--slate-800); margin-bottom: 4px;">Panel de Control</h2>
                    <p style="color: var(--slate-500); font-weight: 500; font-size: 0.875rem;">Dirección de Ceremonial | Gestión de Recursos</p>
                </div>
            </div>
            
            <div class="layout-split">
                <div class="main-column">
                    <!-- Quick Stats -->
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-md); margin-bottom: var(--space-lg)">
                        <div class="card" style="padding: 20px; text-align: center;">
                            <div style="font-size: 0.75rem; color: var(--slate-500); text-transform: uppercase; font-weight: 600; letter-spacing: 0.05em; margin-bottom: 8px;">Pedidos Totales</div>
                            <div style="font-size: 1.75rem; font-weight: 700; color: var(--slate-800);">${App.state.requests.length}</div>
                        </div>
                        <div class="card" style="padding: 20px; text-align: center;">
                            <div style="font-size: 0.75rem; color: var(--slate-500); text-transform: uppercase; font-weight: 600; letter-spacing: 0.05em; margin-bottom: 8px;">Operadores</div>
                            <div style="font-size: 1.75rem; font-weight: 700; color: var(--slate-800);">${App.state.operators.length}</div>
                        </div>
                        <div class="card" style="padding: 20px; text-align: center;">
                            <div style="font-size: 0.75rem; color: var(--slate-500); text-transform: uppercase; font-weight: 600; letter-spacing: 0.05em; margin-bottom: 8px;">Localidades</div>
                            <div style="font-size: 1.75rem; font-weight: 700; color: var(--slate-800);">${App.state.localities.length}</div>
                        </div>
                    </div>

                    <div class="icon-grid">
                        <a href="#new-request" class="icon-card" style="background: var(--primary-main);"><i data-lucide="plus-circle" style="color: var(--white)"></i><span style="color: var(--white); font-weight: 600;">Nuevo Pedido</span></a>
                        <a href="#requests" class="icon-card" style="background: var(--slate-100); color: var(--slate-700);"><i data-lucide="list" style="color: var(--primary-main)"></i><span style="font-weight: 600;">Ver Todos</span></a>
                        <a href="#resources" class="icon-card" style="background: var(--slate-100); color: var(--slate-700);"><i data-lucide="package" style="color: var(--primary-main)"></i><span style="font-weight: 600;">Inventario</span></a>
                        <a href="#settings" class="icon-card" style="background: var(--slate-100); color: var(--slate-700);"><i data-lucide="sliders" style="color: var(--primary-main)"></i><span style="font-weight: 600;">Configuración</span></a>
                        <a href="#" class="icon-card" style="background: var(--slate-100); color: var(--slate-700);" onclick="App.exportExcel()"><i data-lucide="file-spreadsheet" style="color: var(--primary-main)"></i><span style="font-weight: 600;">Excel</span></a>
                        <a href="#resources" class="icon-card" style="background: var(--slate-100); color: var(--slate-700);"><i data-lucide="calendar-days" style="color: var(--primary-main)"></i><span style="font-weight: 600;">Agenda</span></a>
                    </div>
                </div>
                <div class="side-column">
                    <div class="card" style="height: 100%; padding: var(--space-lg);">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-md)">
                            <h3 style="color: var(--slate-800); font-size: 0.9375rem; font-weight: 700;">Eventos de Hoy</h3>
                            <i data-lucide="calendar" style="width: 16px; color: var(--slate-400)"></i>
                        </div>
                        <div id="daily-prestaciones" class="daily-list"></div>
                    </div>
                </div>
            </div>
        `,

        newRequest: () => {
            const data = App.state.tempRequest;
            const isEditing = App.state.editingId !== null;
            return `
                <div class="header-section" style="margin-bottom: var(--space-lg)">
                    <h2 style="font-size: 1.5rem; font-weight: 700; color: var(--slate-800)">
                        ${isEditing ? 'Editar Pedido' : 'Nuevo Pedido de Ceremonial'}
                    </h2>
                </div>
                <form id="event-form" onsubmit="App.handleFormSubmit(event)" oninput="App.saveTempData(); App.saveDraft();">
                    <div class="card" style="margin-bottom: var(--space-lg)">
                        <h4 style="margin-bottom: var(--space-md); color: var(--slate-700)">Datos del Evento</h4>
                        <div style="display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: var(--space-md)">
                            <div class="form-group">
                                <label class="label">Nombre del Evento</label>
                                <input type="text" id="eventName" class="input" value="${data.eventName}" required>
                            </div>
                            <div class="form-group">
                                <label class="label">Fecha</label>
                                <input type="date" id="eventDate" class="input" value="${data.eventDate}" required>
                            </div>
                            <div class="form-group">
                                <label class="label">Inicio</label>
                                <input type="time" id="startTime" class="input" value="${data.startTime}" required>
                            </div>
                            <div class="form-group">
                                <label class="label">Fin</label>
                                <input type="time" id="endTime" class="input" value="${data.endTime}" required>
                            </div>
                        </div>
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: var(--space-md)">
                            <div class="form-group">
                                <label class="label">Localidad</label>
                                <select id="location" class="select" onchange="App.handleLocationChange(this.value)">
                                    <option value="">Seleccionar...</option>
                                    ${App.state.localities.map(loc => `<option value="${loc.id}" ${data.location === loc.id ? 'selected' : ''}>${loc.name}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="label">Barrio</label>
                                <select id="suburb" class="select">
                                    <option value="">Seleccionar...</option>
                                    ${App.state.neighborhoods
                                        .filter(n => n.locality_id === data.location)
                                        .map(n => `<option value="${n.name}" ${data.suburb === n.name ? 'selected' : ''}>${n.name}</option>`).join('')}
                                </select>
                            </div>
                             <div class="form-group">
                                <label class="label">Dirección</label>
                                <input type="text" id="address" class="input" value="${data.address}" required>
                            </div>
                        </div>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-md)">
                            <div class="form-group">
                                <label class="label">Tipo de Institución</label>
                                <select id="inst-type" class="select">
                                    ${App.state.institutionTypes.map(t => `<option ${data.instType === t.name ? 'selected' : ''}>${t.name}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="label">Tipo de Evento</label>
                                <select id="event-type" class="select">
                                    ${App.state.eventTypes.map(t => `<option ${data.eventType === t.name ? 'selected' : ''}>${t.name}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="tabs-container">
                        <div class="tabs-header">
                            <button type="button" class="tab-btn ${App.state.activeTab === 'corralon' ? 'active' : ''}" onclick="App.switchTab('corralon')">Corralón</button>
                            <button type="button" class="tab-btn ${App.state.activeTab === 'sonido' ? 'active' : ''}" onclick="App.switchTab('sonido')">Sonido</button>
                            <button type="button" class="tab-btn ${App.state.activeTab === 'electro' ? 'active' : ''}" onclick="App.switchTab('electro')">Electromecánica</button>
                        </div>
                        <div class="tab-content card">${App.renderTabContent()}</div>
                    </div>
                    <div style="margin-top: var(--space-xl); display: flex; justify-content: flex-end; gap: var(--space-md)">
                        <button type="button" class="btn" style="background: var(--slate-200)" onclick="App.cancelEdit()">Cancelar</button>
                        <button type="submit" class="btn btn-primary">${isEditing ? 'Guardar Cambios' : 'Registrar Pedido'}</button>
                    </div>
                </form>
            `;
        },

        requestList: () => {
            const query = (App.state.searchQuery || '').toLowerCase();
            const filtered = App.state.requests.filter(r => 
                r.eventName.toLowerCase().includes(query) || 
                r.address.toLowerCase().includes(query)
            ).sort((a,b) => new Date(b.eventDate) - new Date(a.eventDate));
            return `
                <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; justify-content: space-between; align-items: center;">
                    <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Lista de Pedidos</h2>
                    <div style="position: relative; width: 320px;">
                        <i data-lucide="search" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); width: 16px; color: var(--slate-400);"></i>
                        <input type="text" class="input" placeholder="Buscar por evento or lugar..." style="padding-left: 36px; height: 40px; font-size: 0.875rem;" oninput="App.handleSearch(this.value)" value="${App.state.searchQuery}">
                    </div>
                </div>
                <div class="card" style="padding: 0; overflow: hidden;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Evento</th>
                                <th>Fecha</th>
                                <th>Ubicación</th>
                                <th style="text-align: right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.length > 0 ? filtered.map(r => `
                                <tr>
                                    <td><strong>${App.utils.escapeHTML(r.eventName)}</strong></td>
                                    <td style="color: var(--slate-500)">${r.eventDate}</td>
                                    <td>${App.utils.escapeHTML(r.address)}</td>
                                    <td style="text-align: right">
                                        <div class="actions" style="display: flex; gap: 8px; justify-content: flex-end">
                                            <button class="btn" style="padding: 6px; background: transparent; color: var(--slate-400)" onclick="App.viewRequest('${r.id}')"><i data-lucide="eye" style="width: 18px"></i></button>
                                            <button class="btn" style="padding: 6px; background: transparent; color: var(--slate-400)" onclick="App.editRequest('${r.id}')"><i data-lucide="edit-3" style="width: 18px"></i></button>
                                            <button class="btn" style="padding: 6px; background: transparent; color: var(--slate-400)" onclick="App.exportPDF('${r.id}')"><i data-lucide="download" style="width: 18px"></i></button>
                                            <button class="btn" style="padding: 6px; background: transparent; color: var(--danger); opacity: 0.8" onclick="App.deleteRequest('${r.id}')"><i data-lucide="trash-2" style="width: 18px"></i></button>
                                        </div>
                                    </td>
                                </tr>`).join('') : `
                                <tr>
                                    <td colspan="4" style="padding: 60px; text-align: center;">
                                        <div style="color: var(--slate-300); margin-bottom: 12px;"><i data-lucide="search-x" style="width: 48px; height: 48px;"></i></div>
                                        <div style="color: var(--slate-500); font-weight: 500;">No se encontraron pedidos</div>
                                        <div style="color: var(--slate-400); font-size: 0.8125rem;">Intenta con otros términos o crea un nuevo pedido.</div>
                                    </td>
                                </tr>
                            `}
                        </tbody>
                    </table>
                </div>
            `;
        },

        resources: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg)">
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Estado de Recursos (Stock)</h2>
            </div>
            <div class="card">
                <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-md)">
                    ${Object.entries(App.state.resources).map(([k, v]) => `
                        <div style="padding: 16px; border: 1px solid var(--slate-100); border-radius: var(--radius-md); background: var(--slate-50); display: flex; flex-direction: column; align-items: center; gap: 8px;">
                            <div style="font-size: 0.6875rem; color: var(--slate-500); text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">${k.replace('_', ' ')}</div>
                            <div style="font-size: 1.5rem; font-weight: 800; color: var(--slate-800);">${v}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `,

        settings: () => `
            <div class="header-section" style="margin-bottom: var(--space-xl)">
                <h2 style="font-size: 1.5rem; color: var(--primary-main)">Configuración del Sistema</h2>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--space-lg)">
                <div class="card" style="display: flex; flex-direction: column; gap: var(--space-md);">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="background: var(--primary-surface); color: var(--primary-main); padding: 10px; border-radius: 8px;"><i data-lucide="users"></i></div>
                        <div>
                            <h3 style="font-size: 1.125rem; font-weight: 700;">Operadores</h3>
                            <p style="font-size: 0.8125rem; color: var(--slate-500)">Listado de personal técnico.</p>
                        </div>
                    </div>
                    <button class="btn btn-primary" style="width: 100%; margin-top: 8px;" onclick="window.location.hash = 'operators-config'">Configurar</button>
                </div>
                <div class="card" style="display: flex; flex-direction: column; gap: var(--space-md);">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="background: var(--primary-surface); color: var(--primary-main); padding: 10px; border-radius: 8px;"><i data-lucide="map-pin"></i></div>
                        <div>
                            <h3 style="font-size: 1.125rem; font-weight: 700;">Ubicaciones</h3>
                            <p style="font-size: 0.8125rem; color: var(--slate-500)">Localidades y barrios.</p>
                        </div>
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 8px;">
                        <button class="btn btn-primary" style="flex: 1" onclick="window.location.hash = 'localities-config'">Localidades</button>
                        <button class="btn btn-primary" style="flex: 1" onclick="window.location.hash = 'neighborhoods-config'">Barrios</button>
                    </div>
                </div>
                <div class="card" style="display: flex; flex-direction: column; gap: var(--space-md);">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="background: var(--primary-surface); color: var(--primary-main); padding: 10px; border-radius: 8px;"><i data-lucide="settings-2"></i></div>
                        <div>
                            <h3 style="font-size: 1.125rem; font-weight: 700;">Parámetros</h3>
                            <p style="font-size: 0.8125rem; color: var(--slate-500)">Tipos de institución y eventos.</p>
                        </div>
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 8px;">
                        <button class="btn btn-primary" style="flex: 1" onclick="window.location.hash = 'institutions-config'">Instituciones</button>
                        <button class="btn btn-primary" style="flex: 1" onclick="window.location.hash = 'events-config'">Eventos</button>
                    </div>
                </div>
            </div>
        `,

        operatorManagement: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; align-items: center; gap: 16px;">
                <button class="btn" style="padding: 8px; background: transparent;" onclick="window.location.hash = 'settings'"><i data-lucide="chevron-left"></i></button>
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Gestión de Operadores</h2>
            </div>
            <div class="card" style="padding: 0;">
                <div style="padding: var(--space-lg); border-bottom: 1px solid var(--slate-200); display: flex; gap: 12px;">
                    <input type="text" id="new-operator-name" class="input" placeholder="Nombre completo del operador" style="max-width: 400px;">
                    <button class="btn btn-primary" onclick="App.addOperator()"><i data-lucide="plus" style="width: 16px; margin-right: 8px;"></i> Agregar</button>
                </div>
                <table class="data-table">
                    <thead><tr><th>Nombre</th><th style="text-align: right">Acciones</th></tr></thead>
                    <tbody>
                        ${App.state.operators.map(o => `<tr><td>${o.name}</td><td style="text-align: right"><div class="actions"><button class="btn" style="color: var(--slate-400); background: transparent;" onclick="App.updateOperator('${o.id}', '${o.name}')"><i data-lucide="edit-2" style="width: 18px;"></i></button><button class="btn" style="color: var(--danger); background: transparent;" onclick="App.deleteOperator('${o.id}')"><i data-lucide="trash-2" style="width: 18px;"></i></button></div></td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        `,

        localityManagement: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; align-items: center; gap: 16px;">
                <button class="btn" style="padding: 8px; background: transparent;" onclick="window.location.hash = 'settings'"><i data-lucide="chevron-left"></i></button>
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Localidades</h2>
            </div>
            <div class="card" style="padding: 0;">
                <div style="padding: var(--space-lg); border-bottom: 1px solid var(--slate-200); display: flex; gap: 12px;">
                    <input type="text" id="new-locality-name" class="input" placeholder="Nombre de la localidad" style="max-width: 400px;">
                    <button class="btn btn-primary" onclick="App.addLocality()"><i data-lucide="plus" style="width: 16px; margin-right: 8px;"></i> Agregar</button>
                </div>
                <table class="data-table">
                    <thead><tr><th>Localidad</th><th style="text-align: right">Acciones</th></tr></thead>
                    <tbody>
                        ${App.state.localities.map(l => `<tr><td>${l.name}</td><td style="text-align: right"><div class="actions"><button class="btn" style="color: var(--slate-400); background: transparent;" onclick="App.updateLocality('${l.id}', '${l.name}')"><i data-lucide="edit-2" style="width: 18px;"></i></button><button class="btn" style="color: var(--danger); background: transparent;" onclick="App.deleteLocality('${l.id}')"><i data-lucide="trash-2" style="width: 18px;"></i></button></div></td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        `,

        neighborhoodManagement: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; align-items: center; gap: 16px;">
                <button class="btn" style="padding: 8px; background: transparent;" onclick="window.location.hash = 'settings'"><i data-lucide="chevron-left"></i></button>
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Barrios</h2>
            </div>
            <div class="card" style="padding: 0;">
                <div style="padding: var(--space-lg); border-bottom: 1px solid var(--slate-200); display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px;">
                    <select id="new-neighborhood-locality" class="select">
                        <option value="">Seleccionar Localidad...</option>
                        ${App.state.localities.map(l => `<option value="${l.id}">${l.name}</option>`).join('')}
                    </select>
                    <input type="text" id="new-neighborhood-name" class="input" placeholder="Nombre del barrio">
                    <button class="btn btn-primary" onclick="App.addNeighborhood()"><i data-lucide="plus" style="width: 16px; margin-right: 8px;"></i> Agregar</button>
                </div>
                <table class="data-table">
                    <thead><tr><th>Barrio</th><th>Localidad</th><th style="text-align: right">Acciones</th></tr></thead>
                    <tbody>
                        ${App.state.neighborhoods.map(n => {
                            const loc = App.state.localities.find(l => l.id === n.locality_id);
                            return `<tr><td>${n.name}</td><td><span style="color: var(--slate-400)">${loc ? loc.name : ''}</span></td><td style="text-align: right"><div class="actions"><button class="btn" style="color: var(--danger); background: transparent;" onclick="App.deleteNeighborhood('${n.id}')"><i data-lucide="trash-2" style="width: 18px;"></i></button></div></td></tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `,

        institutionTypeManagement: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; align-items: center; gap: 16px;">
                <button class="btn" style="padding: 8px; background: transparent;" onclick="window.location.hash = 'settings'"><i data-lucide="chevron-left"></i></button>
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Tipos de Institución</h2>
            </div>
            <div class="card" style="padding: 0;">
                <div style="padding: var(--space-lg); border-bottom: 1px solid var(--slate-200); display: flex; gap: 12px;">
                    <input type="text" id="new-inst-type-name" class="input" placeholder="Ej: Escuela, ONG" style="max-width: 400px;">
                    <button class="btn btn-primary" onclick="App.addInstitutionType()"><i data-lucide="plus" style="width: 16px; margin-right: 8px;"></i> Agregar</button>
                </div>
                <table class="data-table">
                    <thead><tr><th>Categoría</th><th style="text-align: right">Acciones</th></tr></thead>
                    <tbody>
                        ${App.state.institutionTypes.map(t => `<tr><td>${t.name}</td><td style="text-align: right"><div class="actions"><button class="btn" style="color: var(--slate-400); background: transparent;" onclick="App.updateInstitutionType('${t.id}', '${t.name}')"><i data-lucide="edit-2" style="width: 18px;"></i></button><button class="btn" style="color: var(--danger); background: transparent;" onclick="App.deleteInstitutionType('${t.id}')"><i data-lucide="trash-2" style="width: 18px;"></i></button></div></td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        `,

        eventTypeManagement: () => `
            <div class="header-section" style="margin-bottom: var(--space-lg); display: flex; align-items: center; gap: 16px;">
                <button class="btn" style="padding: 8px; background: transparent;" onclick="window.location.hash = 'settings'"><i data-lucide="chevron-left"></i></button>
                <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--slate-800)">Tipos de Evento</h2>
            </div>
            <div class="card" style="padding: 0;">
                <div style="padding: var(--space-lg); border-bottom: 1px solid var(--slate-200); display: flex; gap: 12px;">
                    <input type="text" id="new-event-type-name" class="input" placeholder="Ej: Acto Oficial, Inauguración" style="max-width: 400px;">
                    <button class="btn btn-primary" onclick="App.addEventType()"><i data-lucide="plus" style="width: 16px; margin-right: 8px;"></i> Agregar</button>
                </div>
                <table class="data-table">
                    <thead><tr><th>Categoría</th><th style="text-align: right">Acciones</th></tr></thead>
                    <tbody>
                        ${App.state.eventTypes.map(t => `<tr><td>${t.name}</td><td style="text-align: right"><div class="actions"><button class="btn" style="color: var(--slate-400); background: transparent;" onclick="App.updateEventType('${t.id}', '${t.name}')"><i data-lucide="edit-2" style="width: 18px;"></i></button><button class="btn" style="color: var(--danger); background: transparent;" onclick="App.deleteEventType('${t.id}')"><i data-lucide="trash-2" style="width: 18px;"></i></button></div></td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        `
    },

    renderTabContent() {
        const tab = this.state.activeTab;
        const res = this.state.tempRequest.resources;
        if (tab === 'corralon') {
            return `
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-lg)">
                    <div class="form-group"><label class="label">Sillas</label><input type="number" id="req-sillas" class="input" value="${res.sillas}" min="0"></div>
                    <div class="form-group"><label class="label">Mesas</label><input type="number" id="req-mesas" class="input" value="${res.mesas}" min="0"></div>
                    <div class="form-group"><label class="label">Mojones</label><input type="number" id="req-mojones" class="input" value="${res.mojones}" min="0"></div>
                    <div class="form-group"><label class="label">Tarimas 30cm</label><input type="number" id="req-t30" class="input" value="${res.t30}" min="0"></div>
                    <div class="form-group"><label class="label">Tarimas 60cm</label><input type="number" id="req-t60" class="input" value="${res.t60}" min="0"></div>
                    <div class="form-group"><label class="label">Con Plataforma</label><input type="number" id="req-plataforma" class="input" value="${res.plataforma}" min="0"></div>
                    <div class="form-group"><label class="label">Vallas (mtrs)</label><input type="number" id="req-vallas" class="input" value="${res.vallas}" min="0"></div>
                    <div class="form-group"><label class="label">Escenario</label><input type="text" id="req-escenario" class="input" value="${res.escenario}" placeholder="Si/No"></div>
                    <div class="form-group"><label class="label">Baños</label><input type="number" id="req-banos" class="input" value="${res.banos}" min="0"></div>
                </div>
            `;
        } else if (tab === 'sonido') {
            return `
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-lg)">
                    <div class="form-group">
                        <label class="label">Operador</label>
                        <select id="req-operador" class="select">
                            <option value="">Seleccionar...</option>
                            ${this.state.operators.map(o => `<option ${res.operador === o.name ? 'selected' : ''}>${o.name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group"><label class="label">Parlantes</label><input type="number" id="req-parlantes" class="input" value="${res.parlantes}"></div>
                    <div class="form-group"><label class="label">Micrófonos</label><input type="number" id="req-microfonos" class="input" value="${res.microfonos}"></div>
                    <div class="form-group"><label class="label">Proyector</label><input type="text" id="req-proyector" class="input" value="${res.proyector}" placeholder="Si/No"></div>
                </div>
            `;
        }
        return `<p style="padding: 20px; color: var(--slate-500); text-align: center;">Servicios técnicos adicionales.</p>`;
    },

    handleLocationChange(loc) {
        this.saveTempData();
        this.state.tempRequest.location = loc;
        this.state.tempRequest.suburb = '';
        this.render();
    },

    saveTempData() {
        const d = this.state.tempRequest;
        d.eventName = document.getElementById('eventName')?.value || d.eventName;
        d.eventDate = document.getElementById('eventDate')?.value || d.eventDate;
        d.startTime = document.getElementById('startTime')?.value || d.startTime;
        d.endTime = document.getElementById('endTime')?.value || d.endTime;
        d.location = document.getElementById('location')?.value || d.location;
        d.suburb = document.getElementById('suburb')?.value || d.suburb;
        d.address = document.getElementById('address')?.value || d.address;
        d.instType = document.getElementById('inst-type')?.value || d.instType;
        d.eventType = document.getElementById('event-type')?.value || d.eventType;

        const res = d.resources;
        if (document.getElementById('req-sillas')) res.sillas = Math.max(0, parseInt(document.getElementById('req-sillas').value) || 0);
        if (document.getElementById('req-mesas')) res.mesas = Math.max(0, parseInt(document.getElementById('req-mesas').value) || 0);
        if (document.getElementById('req-mojones')) res.mojones = Math.max(0, parseInt(document.getElementById('req-mojones').value) || 0);
        if (document.getElementById('req-t30')) res.t30 = Math.max(0, parseInt(document.getElementById('req-t30').value) || 0);
        if (document.getElementById('req-t60')) res.t60 = Math.max(0, parseInt(document.getElementById('req-t60').value) || 0);
        if (document.getElementById('req-plataforma')) res.plataforma = Math.max(0, parseInt(document.getElementById('req-plataforma').value) || 0);
        if (document.getElementById('req-vallas')) res.vallas = Math.max(0, parseInt(document.getElementById('req-vallas').value) || 0);
        if (document.getElementById('req-escenario')) res.escenario = document.getElementById('req-escenario').value;
        if (document.getElementById('req-banos')) res.banos = Math.max(0, parseInt(document.getElementById('req-banos').value) || 0);
        if (document.getElementById('req-operador')) res.operador = document.getElementById('req-operador').value;
        if (document.getElementById('req-parlantes')) res.parlantes = Math.max(0, parseInt(document.getElementById('req-parlantes').value) || 0);
        if (document.getElementById('req-microfonos')) res.microfonos = Math.max(0, parseInt(document.getElementById('req-microfonos').value) || 0);
        if (document.getElementById('req-proyector')) res.proyector = document.getElementById('req-proyector').value;
    },

    switchTab(tab) {
        this.saveTempData();
        this.state.activeTab = tab;
        this.render();
    },

    renderDailyList() {
        const list = document.getElementById('daily-prestaciones');
        if (!list) return;
        const today = new Date().toISOString().split('T')[0];
        const todays = this.state.requests.filter(r => r.eventDate === today);
        if (todays.length === 0) {
            list.innerHTML = '<p style="color:var(--slate-400);font-size:0.8rem">Sin eventos hoy.</p>';
            return;
        }
        list.innerHTML = todays.map(r => `
            <div class="daily-item">
                <div style="flex-grow: 1;">
                    <div class="daily-item-title">${App.utils.escapeHTML(r.eventName)}</div>
                    <div class="daily-item-time">${r.startTime}hs - ${App.utils.escapeHTML(r.address)}</div>
                </div>
                <div style="display: flex; gap: 4px;">
                    <button onclick="App.viewRequest('${r.id}')" style="padding: 4px; background: transparent; border: none; cursor: pointer; color: var(--slate-400);"><i data-lucide="eye" style="width: 14px;"></i></button>
                    <button onclick="App.editRequest('${r.id}')" style="padding: 4px; background: transparent; border: none; cursor: pointer; color: var(--slate-400);"><i data-lucide="edit-3" style="width: 14px;"></i></button>
                    <button onclick="App.exportPDF('${r.id}')" style="padding: 4px; background: transparent; border: none; cursor: pointer; color: var(--slate-400);"><i data-lucide="download" style="width: 14px;"></i></button>
                </div>
            </div>
        `).join('');
        lucide.createIcons();
    },

    async handleFormSubmit(e) {
        e.preventDefault();
        this.saveTempData();
        const d = this.state.tempRequest;
        
        // Logical validation: End time must be after Start time
        if (d.startTime && d.endTime && d.endTime <= d.startTime) {
            this.toast('La hora de finalización debe ser posterior al inicio', 'error');
            return;
        }

        const data = { ...this.state.tempRequest, id: this.state.editingId || Date.now() };
        try {
            const { error } = await this.supabase.from('requests').upsert(data);
            if (error) throw error;
            this.toast('Pedido guardado correctamente');
            this.resetTempRequest();
            this.loadData();
            window.location.hash = 'requests';
        } catch (err) { this.toast(err.message, 'error'); }
    },

    editRequest(id) {
        const r = this.state.requests.find(x => String(x.id) === String(id));
        if (r) {
            this.state.editingId = r.id;
            this.state.tempRequest = JSON.parse(JSON.stringify(r));
            window.location.hash = 'new-request';
        }
    },

    cancelEdit() {
        this.resetTempRequest();
        window.location.hash = 'dashboard';
    },

    viewRequest(id) {
        const r = this.state.requests.find(x => String(x.id) === String(id));
        if (!r) return;
        this.renderViewModal(r);
    },

    renderViewModal(r) {
        let overlay = document.getElementById('modal-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'modal-overlay';
            overlay.className = 'modal-overlay';
            overlay.onclick = (e) => { if (e.target === overlay) this.closeModal(); };
            document.body.appendChild(overlay);
        }

        const res = r.resources;
        const resourceItems = Object.entries(res)
            .filter(([_, val]) => val && val !== 0 && val !== 'No')
            .map(([key, val]) => `
                <div class="resource-item-mini">
                    <span>${key.replace('_', ' ').toUpperCase()}</span>
                    <span>${val}</span>
                </div>
            `).join('');

        overlay.innerHTML = `
            <div class="modal-content animate-fade-in">
                <div class="modal-header">
                    <h3>Detalles del Pedido</h3>
                    <button class="modal-close" onclick="App.closeModal()"><i data-lucide="x"></i></button>
                </div>
                <div class="modal-body">
                    <div class="view-section">
                        <span class="view-section-title">Información General</span>
                        <div class="view-grid">
                            <div class="view-item"><div class="view-label">Evento</div><div class="view-value">${App.utils.escapeHTML(r.eventName)}</div></div>
                            <div class="view-item"><div class="view-label">Fecha</div><div class="view-value">${r.eventDate}</div></div>
                            <div class="view-item"><div class="view-label">Horario</div><div class="view-value">${r.startTime}hs a ${r.endTime}hs</div></div>
                            <div class="view-item"><div class="view-label">Tipo de Institución</div><div class="view-value">${r.instType}</div></div>
                        </div>
                    </div>
                    <div class="view-section">
                        <span class="view-section-title">Ubicación</span>
                        <div class="view-grid">
                            <div class="view-item"><div class="view-label">Dirección</div><div class="view-value">${App.utils.escapeHTML(r.address)}</div></div>
                            <div class="view-item"><div class="view-label">Barrio/Localidad</div><div class="view-value">${App.utils.escapeHTML(r.suburb || '')}</div></div>
                        </div>
                    </div>
                    ${resourceItems ? `
                    <div class="view-section">
                        <span class="view-section-title">Recursos Solicitados</span>
                        <div class="resource-list-mini">${resourceItems}</div>
                    </div>` : ''}
                </div>
                <div class="modal-footer">
                    <button class="btn" style="background: var(--slate-200)" onclick="App.editRequest('${r.id}'); App.closeModal();">
                        <i data-lucide="edit-3"></i> Editar
                    </button>
                    <button class="btn btn-primary" onclick="App.exportPDF('${r.id}')">
                        <i data-lucide="printer"></i> Imprimir
                    </button>
                </div>
            </div>
        `;
        overlay.classList.add('active');
        lucide.createIcons();
    },

    closeModal() {
        const overlay = document.getElementById('modal-overlay');
        if (overlay) overlay.classList.remove('active');
    },

    async deleteRequest(id) {
        if (!confirm('¿Eliminar este pedido?')) return;
        try {
            const { error } = await this.supabase.from('requests').delete().eq('id', id);
            if (error) throw error;
            this.toast('Pedido eliminado');
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    // Management Logic
    async addOperator() {
        const name = document.getElementById('new-operator-name')?.value;
        if (!name) return;
        try {
            await this.supabase.from('operators').insert([{ name }]);
            this.toast('Agregado');
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async deleteOperator(id) {
        if (!confirm('¿Eliminar?')) return;
        try {
            await this.supabase.from('operators').delete().eq('id', id);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async updateOperator(id, oldName) {
        const name = prompt('Nuevo nombre:', oldName);
        if (!name || name === oldName) return;
        try {
            await this.supabase.from('operators').update({ name }).eq('id', id);
            this.loadData();
            this.toast('Actualizado');
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async addLocality() {
        const name = document.getElementById('new-locality-name')?.value;
        if (!name) return;
        try {
            await this.supabase.from('localities').insert([{ name }]);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async deleteLocality(id) {
        if (!confirm('¿Eliminar?')) return;
        try {
            await this.supabase.from('localities').delete().eq('id', id);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async updateLocality(id, oldName) {
        const name = prompt('Nuevo nombre:', oldName);
        if (!name || name === oldName) return;
        try {
            await this.supabase.from('localities').update({ name }).eq('id', id);
            this.loadData();
            this.toast('Actualizado');
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async addNeighborhood() {
        const locId = document.getElementById('new-neighborhood-locality')?.value;
        const name = document.getElementById('new-neighborhood-name')?.value;
        if (!locId || !name) return;
        try {
            await this.supabase.from('neighborhoods').insert([{ locality_id: locId, name }]);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async deleteNeighborhood(id) {
        if (!confirm('¿Eliminar?')) return;
        try {
            await this.supabase.from('neighborhoods').delete().eq('id', id);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async addInstitutionType() {
        const name = document.getElementById('new-inst-type-name')?.value;
        if (!name) return;
        try {
            await this.supabase.from('institution_types').insert([{ name }]);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async deleteInstitutionType(id) {
        if (!confirm('¿Eliminar?')) return;
        try {
            await this.supabase.from('institution_types').delete().eq('id', id);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async updateInstitutionType(id, oldName) {
        const name = prompt('Editar categoría:', oldName);
        if (!name || name === oldName) return;
        try {
            await this.supabase.from('institution_types').update({ name }).eq('id', id);
            this.loadData();
            this.toast('Actualizado');
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async addEventType() {
        const name = document.getElementById('new-event-type-name')?.value;
        if (!name) return;
        try {
            await this.supabase.from('event_types').insert([{ name }]);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async deleteEventType(id) {
        if (!confirm('¿Eliminar?')) return;
        try {
            await this.supabase.from('event_types').delete().eq('id', id);
            this.loadData();
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async updateEventType(id, oldName) {
        const name = prompt('Editar categoría:', oldName);
        if (!name || name === oldName) return;
        try {
            await this.supabase.from('event_types').update({ name }).eq('id', id);
            this.loadData();
            this.toast('Actualizado');
        } catch (err) { this.toast(err.message, 'error'); }
    },

    async exportPDF(id) {
        const r = this.state.requests.find(x => String(x.id) === String(id));
        if (!r) return;
        
        this.toast('Generando PDF...', 'info');

        try {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();

            // Header
            doc.setFillColor(255, 107, 0); // Primary Main
            doc.rect(0, 0, 210, 40, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(22);
            doc.text('Planilla de Pedido Ceremonial', 15, 25);
            doc.setFontSize(10);
            doc.text(`ID: ${r.id} | Fecha Emisión: ${new Date().toLocaleDateString()}`, 15, 33);

            // Event Details
            doc.setTextColor(30, 41, 59); // Slate 800
            doc.setFontSize(14);
            doc.text('Datos del Evento', 15, 55);
            doc.setDrawColor(226, 232, 240); // Slate 200
            doc.line(15, 57, 195, 57);

            const eventData = [
                ['Evento', r.eventName],
                ['Fecha', r.eventDate],
                ['Horario', `${r.startTime}hs a ${r.endTime}hs`],
                ['Ubicación', r.address],
                ['Tipo de Institución', r.instType],
                ['Tipo de Evento', r.eventType]
            ];

            doc.autoTable({
                startY: 62,
                head: [['Campo', 'Información']],
                body: eventData,
                theme: 'striped',
                headStyles: { fillColor: [71, 85, 105] } // Slate 600
            });

            // Resources Details
            doc.setFontSize(14);
            doc.text('Recursos Solicitados', 15, doc.lastAutoTable.finalY + 15);
            doc.line(15, doc.lastAutoTable.finalY + 17, 195, doc.lastAutoTable.finalY + 17);

            const res = r.resources;
            const resourceData = Object.entries(res)
                .filter(([_, val]) => val && val !== 0 && val !== 'No')
                .map(([key, val]) => [key.replace('_', ' ').toUpperCase(), val]);

            if (resourceData.length > 0) {
                doc.autoTable({
                    startY: doc.lastAutoTable.finalY + 22,
                    head: [['Recurso', 'Cantidad/Detalle']],
                    body: resourceData,
                    theme: 'grid',
                    headStyles: { fillColor: [255, 107, 0] }
                });
            } else {
                doc.setFontSize(10);
                doc.text('No se solicitaron recursos específicos.', 15, doc.lastAutoTable.finalY + 25);
            }

            // Footer
            const pageHeight = doc.internal.pageSize.height;
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184); // Slate 400
            doc.text('Municipalidad de Berazategui - Sistema de Gestión de Ceremonial', 105, pageHeight - 10, { align: 'center' });

            doc.save(`Pedido_${r.id}_${r.eventName.replace(/\s+/g, '_')}.pdf`);
            this.toast('PDF Descargado', 'success');
        } catch (err) {
            console.error(err);
            this.toast('Error al generar PDF', 'error');
        }
    },

    exportExcel() {
        this.toast('Exportando a Excel...', 'info');
        // This would require a library like SheetJS, keeping mock for now as per plan
        setTimeout(() => this.toast('Excel Descargado'), 1000);
    }
};

window.onload = () => App.init();
