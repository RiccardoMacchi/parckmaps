import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Crosshair, ImagePlus, X } from 'lucide-react';
import { Modal } from '@/components/ui/Overlays';
import { Badge, Button } from '@/components/ui/Primitives';
import { ParkMap, type ParkMapHandle } from './ParkMap';
import { EquipmentChips, SportChips } from './ParkBadges';
import { useTranslation } from '@/hooks/useTranslation';
import { useToastStore } from '@/store/toastStore';
import { useParkStore } from '@/store/parkStore';
import { useCreatePark, useUpdatePark } from '@/hooks/useParks';
import { parkRepository } from '@/services/parks/parkRepository';
import { locationService, LocationError } from '@/services/parks/locationService';
import { findLikelyDuplicates, type DuplicateCandidate } from '@/services/parks/dedup';
import {
  ACCESS_KEY,
  EQUIPMENT_KEY,
  SPORT_ICON,
  SPORT_KEY,
  SURFACE_KEY,
  VISIBILITY_HINT_KEY,
  VISIBILITY_KEY,
} from '@/utils/parkConstants';
import {
  ACCESS_TYPES,
  EMPTY_PARK_FILTERS,
  EQUIPMENT_TYPES,
  PARK_VISIBILITIES,
  SPORT_TYPES,
  SURFACE_TYPES,
} from '@/types/parks';
import { formatDistance } from '@/utils/geo';
import { cn } from '@/utils/cn';
import type {
  EquipmentType,
  Park,
  ParkDraft,
  ParkVisibility,
  SportType,
} from '@/types/parks';
import type { TranslationKey } from '@/context/i18n';

// =====================================================================
// Flusso guidato di aggiunta/modifica parco:
// 1) posizione (mappa o GPS) + controllo duplicati vicini;
// 2) dettagli (nome, descrizione, indirizzo);
// 3) attrezzi e caratteristiche;
// 4) foto (opzionali), visibilità, anteprima e conferma.
// =====================================================================

type Step = 0 | 1 | 2 | 3;

const STEP_KEYS: TranslationKey[] = [
  'parks.stepPosition',
  'parks.stepDetails',
  'parks.stepFeatures',
  'parks.stepPreview',
];

interface AddParkWizardProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (park: Park) => void;
  editPark?: Park; // se presente: modalità "proponi modifica"
}

export const AddParkWizard: React.FC<AddParkWizardProps> = ({
  open,
  onClose,
  onCreated,
  editPark,
}) => {
  const { t } = useTranslation();
  const toast = useToastStore((s) => s.push);
  const mapCenter = useParkStore((s) => s.mapCenter);
  const createPark = useCreatePark();
  const updatePark = useUpdatePark();
  const mapRef = useRef<ParkMapHandle>(null);

  const [step, setStep] = useState<Step>(0);
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(
    editPark ? { latitude: editPark.latitude, longitude: editPark.longitude } : null
  );
  const [name, setName] = useState(editPark?.name ?? '');
  const [description, setDescription] = useState(editPark?.description ?? '');
  const [address, setAddress] = useState(editPark?.address ?? '');
  const [city, setCity] = useState(editPark?.city ?? '');
  const [sportTypes, setSportTypes] = useState<SportType[]>(
    editPark?.sportTypes?.length ? editPark.sportTypes : ['calisthenics']
  );
  const [equipment, setEquipment] = useState<EquipmentType[]>(
    editPark?.equipmentTypes ?? []
  );
  const [surfaceType, setSurfaceType] = useState(editPark?.surfaceType ?? 'unknown');
  const [accessType, setAccessType] = useState(editPark?.accessType ?? 'free');
  const [lighting, setLighting] = useState<boolean | undefined>(editPark?.lighting);
  const [openingHours, setOpeningHours] = useState(editPark?.openingHours ?? '');
  const [visibility, setVisibility] = useState<ParkVisibility>(
    editPark?.visibility ?? 'public'
  );
  const [photos, setPhotos] = useState<File[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const initialCenter = useMemo(
    () =>
      position
        ? { lat: position.latitude, lng: position.longitude, zoom: 16 }
        : { ...mapCenter },
    // Solo al mount del wizard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open]
  );

  const useMyPosition = async () => {
    setLocating(true);
    try {
      const pos = await locationService.getCurrentPosition();
      setPosition({ latitude: pos.latitude, longitude: pos.longitude });
      mapRef.current?.setCenter(pos.latitude, pos.longitude, 17);
    } catch (err) {
      const code = err instanceof LocationError ? err.code : 'unavailable';
      toast(
        t(code === 'permission_denied' ? 'parks.locationDenied' : 'parks.locationUnavailable'),
        'warning'
      );
    } finally {
      setLocating(false);
    }
  };

  // Controllo duplicati entro ~100 m quando si conferma la posizione.
  const continueFromPosition = async () => {
    if (!position) {
      toast(t('parks.positionRequired'), 'warning');
      return;
    }
    setCheckingDuplicates(true);
    try {
      const nearby = await parkRepository.searchNearby(
        position.latitude,
        position.longitude,
        150,
        EMPTY_PARK_FILTERS
      );
      const candidates = findLikelyDuplicates(
        name || '',
        position.latitude,
        position.longitude,
        nearby.filter((p) => p.id !== editPark?.id)
      );
      setDuplicates(candidates);
    } catch {
      setDuplicates([]);
    } finally {
      setCheckingDuplicates(false);
      setStep(1);
    }
  };

  const submit = async () => {
    if (!position || name.trim().length < 2) return;
    const draft: ParkDraft = {
      name: name.trim(),
      latitude: position.latitude,
      longitude: position.longitude,
      address: address || undefined,
      city: city || undefined,
      description: description || undefined,
      visibility,
      accessType,
      surfaceType,
      lighting,
      openingHours: openingHours || undefined,
      sportTypes,
      equipment,
    };
    setSaving(true);
    try {
      let parkId: string;
      let created: Park | null = null;
      if (editPark) {
        await updatePark.mutateAsync({ id: editPark.id, draft });
        parkId = editPark.id;
      } else {
        created = await createPark.mutateAsync(draft);
        parkId = created.id;
      }
      // Foto: upload sequenziale dopo il salvataggio; gli errori non
      // bloccano la creazione del parco.
      for (const file of photos) {
        try {
          await parkRepository.uploadPhoto(parkId, file);
        } catch (err) {
          toast(err instanceof Error ? err.message : t('parks.loadError'), 'warning');
        }
      }
      toast(t(editPark ? 'parks.updated' : 'parks.created'), 'success');
      if (created) onCreated?.(created);
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('parks.loadError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const chip = (active: boolean) =>
    cn(
      'rounded-xl border px-3 py-2 text-xs font-medium transition',
      active
        ? 'border-brand bg-brand/10 text-brand'
        : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-ink-700 dark:text-slate-300 dark:hover:bg-ink-700'
    );

  const stepper = (
    <div className="mb-4 flex items-center gap-1">
      {STEP_KEYS.map((key, i) => (
        <React.Fragment key={key}>
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-medium',
              i === step
                ? 'bg-brand text-white'
                : i < step
                  ? 'bg-brand/10 text-brand'
                  : 'bg-slate-100 text-slate-400 dark:bg-ink-700'
            )}
          >
            {t(key)}
          </span>
          {i < STEP_KEYS.length - 1 && (
            <span className="h-px flex-1 bg-slate-200 dark:bg-ink-700" />
          )}
        </React.Fragment>
      ))}
    </div>
  );

  const duplicateBanner = duplicates.length > 0 && (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
      <p className="mb-1.5 flex items-center gap-1.5 font-medium">
        <AlertTriangle size={14} /> {t('parks.duplicateWarning')}
      </p>
      <ul className="space-y-0.5">
        {duplicates.slice(0, 3).map((d) => (
          <li key={d.park.id}>
            {d.park.name} · {formatDistance(d.distanceM)}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t(editPark ? 'parks.editPark' : 'parks.addPark')}
    >
      {stepper}

      {step === 0 && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('parks.pickOnMap')}
          </p>
          <div className="h-64 overflow-hidden rounded-2xl border border-slate-200 dark:border-ink-700">
            <ParkMap
              ref={mapRef}
              center={initialCenter}
              markers={[]}
              draftPosition={position}
              onMapClick={(lat, lng) => setPosition({ latitude: lat, longitude: lng })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="sm" onClick={() => void useMyPosition()} disabled={locating}>
              <Crosshair size={15} />
              {locating ? t('parks.locationLoading') : t('parks.useMyPosition')}
            </Button>
            {position && (
              <Badge>
                {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
              </Badge>
            )}
          </div>
          <div className="flex justify-end">
            <Button
              onClick={() => void continueFromPosition()}
              disabled={!position || checkingDuplicates}
            >
              {t('auth.continue')}
            </Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {duplicateBanner}
          <div>
            <label className="label" htmlFor="park-name">
              {t('parks.name')}
            </label>
            <input
              id="park-name"
              className="input"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="park-description">
              {t('parks.description')}
            </label>
            <textarea
              id="park-description"
              className="input min-h-[80px]"
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="park-address">
                {t('parks.address')}
              </label>
              <input
                id="park-address"
                className="input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="park-city">
                {t('parks.city')}
              </label>
              <input
                id="park-city"
                className="input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(0)}>
              {t('common.back')}
            </Button>
            <Button
              onClick={() => {
                if (name.trim().length < 2) toast(t('parks.nameRequired'), 'warning');
                else setStep(2);
              }}
            >
              {t('auth.continue')}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div>
            <p className="label">{t('parks.sports')}</p>
            <div className="flex flex-wrap gap-2">
              {SPORT_TYPES.map((sport) => {
                const Icon = SPORT_ICON[sport];
                return (
                  <button
                    key={sport}
                    type="button"
                    className={cn(chip(sportTypes.includes(sport)), 'inline-flex items-center gap-1.5')}
                    onClick={() =>
                      setSportTypes((prev) =>
                        prev.includes(sport)
                          ? prev.filter((s) => s !== sport)
                          : [...prev, sport]
                      )
                    }
                  >
                    <Icon size={14} />
                    {t(SPORT_KEY[sport])}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="label">{t('parks.equipment')}</p>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_TYPES.map((eq) => (
                <button
                  key={eq}
                  type="button"
                  className={chip(equipment.includes(eq))}
                  onClick={() =>
                    setEquipment((prev) =>
                      prev.includes(eq) ? prev.filter((e) => e !== eq) : [...prev, eq]
                    )
                  }
                >
                  {t(EQUIPMENT_KEY[eq])}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="park-surface">
                {t('parks.surface')}
              </label>
              <select
                id="park-surface"
                className="input"
                value={surfaceType}
                onChange={(e) => setSurfaceType(e.target.value as typeof surfaceType)}
              >
                {SURFACE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {t(SURFACE_KEY[s])}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="park-access">
                {t('parks.access')}
              </label>
              <select
                id="park-access"
                className="input"
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as typeof accessType)}
              >
                {ACCESS_TYPES.map((a) => (
                  <option key={a} value={a}>
                    {t(ACCESS_KEY[a])}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <p className="label">{t('parks.lighting')}</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={chip(lighting === true)}
                onClick={() => setLighting(lighting === true ? undefined : true)}
              >
                {t('parks.lit')}
              </button>
              <button
                type="button"
                className={chip(lighting === false)}
                onClick={() => setLighting(lighting === false ? undefined : false)}
              >
                {t('parks.notLit')}
              </button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="park-hours">
              {t('parks.hours')}
            </label>
            <input
              id="park-hours"
              className="input"
              placeholder="Mo-Su 07:00-22:00"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
            />
          </div>
          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(1)}>
              {t('common.back')}
            </Button>
            <Button
              onClick={() => {
                if (sportTypes.length === 0) toast(t('parks.sportRequired'), 'warning');
                else setStep(3);
              }}
            >
              {t('auth.continue')}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div>
            <p className="label">{t('parks.photos')}</p>
            <div className="flex flex-wrap gap-2">
              {photos.map((file, i) => (
                <span
                  key={`${file.name}-${i}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-ink-700"
                >
                  <span className="max-w-[140px] truncate">{file.name}</span>
                  <button
                    type="button"
                    aria-label={t('common.delete')}
                    onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
              <label className={cn(chip(false), 'inline-flex cursor-pointer items-center gap-1.5')}>
                <ImagePlus size={14} />
                {t('parks.addPhoto')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])].slice(0, 5 - photos.length);
                    setPhotos((prev) => [...prev, ...files]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <p className="label">{t('parks.visibility')}</p>
            <div className="space-y-1.5">
              {PARK_VISIBILITIES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition',
                    visibility === v
                      ? 'border-brand bg-brand/10'
                      : 'border-slate-300 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-700'
                  )}
                >
                  <span className={cn(visibility === v && 'font-medium text-brand')}>
                    {t(VISIBILITY_KEY[v])}
                  </span>
                  <span className="text-xs text-slate-400">{t(VISIBILITY_HINT_KEY[v])}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Anteprima */}
          <div className="card space-y-2 p-4">
            <p className="font-display font-semibold">{name}</p>
            {(address || city) && (
              <p className="text-xs text-slate-500">
                {[address, city].filter(Boolean).join(', ')}
              </p>
            )}
            {position && (
              <p className="text-xs text-slate-400">
                {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
              </p>
            )}
            {description && <p className="text-sm">{description}</p>}
            <SportChips sports={sportTypes} />
            <EquipmentChips equipment={equipment} />
            <div className="flex flex-wrap gap-1.5 text-xs text-slate-500">
              <Badge>{t(SURFACE_KEY[surfaceType])}</Badge>
              <Badge>{t(ACCESS_KEY[accessType])}</Badge>
              {lighting !== undefined && (
                <Badge>{t(lighting ? 'parks.lit' : 'parks.notLit')}</Badge>
              )}
              <Badge>{t(VISIBILITY_KEY[visibility])}</Badge>
            </div>
          </div>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(2)}>
              {t('common.back')}
            </Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {t('common.confirm')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
