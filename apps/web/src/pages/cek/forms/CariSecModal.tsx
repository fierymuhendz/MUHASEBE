import { useState, type ReactNode } from 'react';
import { Modal } from '@/components/Modal';
import { Button } from '@/components/form';
import { CariSecici } from '../../cari/forms/CariSecici';

interface Props {
  title: string;
  subtitle: string;
  icon: ReactNode;
  onClose: () => void;
  onSelect: (cariId: string) => void;
}

/** Çek giriş/çıkış fişinden önce işlemin yapılacağı cari kartı seçtirir. */
export function CariSecModal({ title, subtitle, icon, onClose, onSelect }: Props) {
  const [cariId, setCariId] = useState<string | null>(null);
  const [denendi, setDenendi] = useState(false);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      subtitle={subtitle}
      icon={icon}
      footer={
        <>
          {denendi && !cariId && <p className="mr-auto text-xs text-rose-600">Cari kart seçin.</p>}
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={() => (setDenendi(true), cariId && onSelect(cariId))}>Devam</Button>
        </>
      }
    >
      <CariSecici seciliId={cariId} onSelect={setCariId} autoFocus />
    </Modal>
  );
}
