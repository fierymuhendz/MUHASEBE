import { describe, expect, it } from 'vitest';
import {
  VARSAYILAN_CARI_TUR_TANIMLARI,
  cariTurEtiketi,
  cariTurKoduOlustur,
  cariTurOneki,
  cariTurleriHatasi,
  onekOner,
} from '@muhasebe/shared';

describe('cari türleri', () => {
  it('Türkçe addan kod ve önek üretir, çakışmada numaralar', () => {
    expect(cariTurKoduOlustur('Şube Bayi', VARSAYILAN_CARI_TUR_TANIMLARI)).toBe('sube-bayi');
    expect(cariTurKoduOlustur('Müşteri', VARSAYILAN_CARI_TUR_TANIMLARI)).toBe('musteri-2');
    expect(onekOner('Çiftçi')).toBe('CIF');
  });

  it('listede olmayan türde varsayılan ada / koda döner', () => {
    expect(cariTurEtiketi([], 'tedarikci')).toBe('Tedarikçi');
    expect(cariTurEtiketi([], 'bayi')).toBe('bayi');
    expect(cariTurEtiketi([{ kod: 'musteri', ad: 'Alıcı', onek: 'ALC' }], 'musteri')).toBe('Alıcı');
    expect(cariTurOneki([], 'musteri')).toBe('MUS');
  });

  it('listeyi doğrular', () => {
    expect(cariTurleriHatasi(VARSAYILAN_CARI_TUR_TANIMLARI)).toBeUndefined();
    expect(cariTurleriHatasi([...VARSAYILAN_CARI_TUR_TANIMLARI, { kod: 'x', ad: 'müşteri', onek: 'XYZ' }])).toMatch(/adında/);
    expect(cariTurleriHatasi([...VARSAYILAN_CARI_TUR_TANIMLARI, { kod: 'x', ad: 'Bayi', onek: 'MUS' }])).toMatch(/öneki/);
    expect(cariTurleriHatasi([{ kod: 'x', ad: 'Bayi', onek: 'b' }])).toMatch(/önek/);
    expect(cariTurleriHatasi([{ kod: 'x', ad: 'Bayi', onek: 'BAY', pasif: true }])).toMatch(/En az bir/);
  });
});
