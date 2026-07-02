const API = {
    // Catalogue
    async getCatalogue()         { return (await fetch('/api/catalogue')).json(); },
    async addCarte(data)         { return (await fetch('/api/catalogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteCarte(id)        { return (await fetch(`/api/catalogue/${id}`, { method: 'DELETE' })).json(); },
    async importCartes(data)     { return (await fetch('/api/catalogue/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },

    // Signaux E/S
    async getSignaux()           { return (await fetch('/api/es')).json(); },
    async addSignal(data)        { return (await fetch('/api/es', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async updateSignal(id, data) { return (await fetch(`/api/es/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteSignal(id)       { return (await fetch(`/api/es/${id}`, { method: 'DELETE' })).json(); },
    async clearSignaux()         { return (await fetch('/api/es', { method: 'DELETE' })).json(); },
    async getAdresse(data)       { return (await fetch('/api/es/adresse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },

    // Racks
    async getRacks()             { return (await fetch('/api/rack')).json(); },
    async addRack(data)          { return (await fetch('/api/rack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteRack(id)         { return (await fetch(`/api/rack/${id}`, { method: 'DELETE' })).json(); },
    async addSlot(rackId, data)  { return (await fetch(`/api/rack/${rackId}/slot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteSlot(rackId, n)  { return (await fetch(`/api/rack/${rackId}/slot/${n}`, { method: 'DELETE' })).json(); },
    async moveSlot(rackId, from, to) { return (await fetch(`/api/rack/${rackId}/slot/${from}/move`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to })
    })).json(); },

    // Logs
    async getLogs(params = {})   {
        const q = new URLSearchParams(params).toString();
        return (await fetch(`/api/logs?${q}`)).json();
    },
    async clearLogs()            { return (await fetch('/api/logs', { method: 'DELETE' })).json(); },
};
