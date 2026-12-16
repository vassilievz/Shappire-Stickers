import { useState } from 'react';
import { Button } from '@/shared/components/primitives';
import { Modal } from '@/shared/components/overlays';
import { TextInput } from '@/shared/components/inputs';
import { validateMetadataText } from '@/domain/validation/whatsappRules';
import type { PackKind, StickerPack, StickerType } from '@/domain/stickerPack';
import { useLibraryStore } from '@/state/libraryStore';
import { friendlyMessage } from '@/shared/errors';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';
import { WhatsAppPackRequirementCallout } from '@/shared/components/WhatsAppPackRequirement';
import { PackKindPicker } from './PackKindPicker';
import { TrayIconPicker } from './TrayIconPicker';

export interface CreatePackSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (pack: StickerPack) => void;
  defaultKind?: PackKind;
  defaultStickerType?: StickerType;
}

export function CreatePackSheet({
  open,
  onClose,
  onCreated,
  defaultKind = 'static',
  defaultStickerType = 'static',
}: CreatePackSheetProps) {
  const { t } = useTranslation();
  const createPack = useLibraryStore((state) => state.createPack);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<PackKind>(defaultKind);
  const [soundSubtype, setSoundSubtype] = useState<StickerType>(
    defaultKind === 'sound' ? defaultStickerType : 'animated',
  );
  const [trayDataUrl, setTrayDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);

  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setName('');
      setKind(defaultKind);
      setSoundSubtype(defaultKind === 'sound' ? defaultStickerType : 'animated');
      setTrayDataUrl(null);
      setTouched(false);
      setSubmitting(false);
    }
  }

  const effectiveStickerType: StickerType =
    kind === 'static' ? 'static' : kind === 'animated' ? 'animated' : soundSubtype;

  const nameErrors = touched ? validateMetadataText(name, 'name') : [];
  const isValid = validateMetadataText(name, 'name').length === 0;

  const handleSubmit = async () => {
    setTouched(true);
    if (!isValid) return;
    setSubmitting(true);
    try {
      const pack = await createPack({
        name,
        kind,
        stickerType: effectiveStickerType,
        trayDataUrl,
      });
      showToast(t('newPack.createdSuccess', { name: pack.name }), 'success');
      onCreated?.(pack);
      onClose();
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('newPack.title')}
      description={t('newPack.description')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void handleSubmit()} loading={submitting}>
            {t('newPack.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <WhatsAppPackRequirementCallout variant="compact" />

        <PackKindPicker
          kind={kind}
          stickerType={effectiveStickerType}
          onChangeKind={setKind}
          onChangeSoundSubtype={setSoundSubtype}
          disabled={submitting}
        />

        <TextInput
          label={t('newPack.nameLabel')}
          name="pack-name"
          value={name}
          maxLength={128}
          placeholder={t('newPack.namePlaceholder')}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(true)}
          error={nameErrors[0]?.message}
          autoComplete="off"
        />

        <TrayIconPicker
          value={trayDataUrl}
          onChange={setTrayDataUrl}
          disabled={submitting}
        />
      </div>
    </Modal>
  );
}
