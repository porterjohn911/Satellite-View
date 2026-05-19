import { useState } from 'react';
import { geocodeAddress } from '../lib/geocode';
import { useStore } from '../lib/store';

export default function AddressBar() {
  const createJob = useStore((s) => s.createJob);
  const pickingLocation = useStore((s) => s.pickingLocation);
  const setPickingLocation = useStore((s) => s.setPickingLocation);
  const [query, setQuery] = useState('');
  const [customer, setCustomer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await geocodeAddress(query);
      if (!result) {
        setError('Address not found. Try adding a city and state.');
        return;
      }
      createJob({
        customerName: customer || 'New Job',
        address: result.displayName,
        center: { lat: result.lat, lng: result.lng },
      });
      setQuery('');
      setCustomer('');
    } catch (err) {
      setError('Geocoding failed. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  function onTogglePick() {
    setPickingLocation(!pickingLocation);
  }

  return (
    <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-2">
      <input
        className="field-input flex-1 min-w-0"
        placeholder="Customer name (optional)"
        value={customer}
        onChange={(e) => setCustomer(e.target.value)}
      />
      <input
        className="field-input flex-[2] min-w-0"
        placeholder="Street address, city, state"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button
        type="submit"
        className="field-btn field-btn-primary whitespace-nowrap"
        disabled={busy || !query.trim()}
      >
        {busy ? 'Searching…' : 'Locate'}
      </button>
      <button
        type="button"
        onClick={onTogglePick}
        className={`field-btn whitespace-nowrap ${pickingLocation ? 'field-btn-primary' : ''}`}
        title="Tap on the map to drop a pin at the property"
      >
        {pickingLocation ? 'Cancel pin' : 'Pick on map'}
      </button>
      {error && (
        <div className="text-xs text-red-400 self-center sm:ml-2 w-full sm:w-auto">
          {error}
        </div>
      )}
    </form>
  );
}
