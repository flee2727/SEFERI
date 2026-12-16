import { auth } from '../../firebase';

const ASSISTANT_ENDPOINT = process.env.EXPO_PUBLIC_SEFERI_ASSISTANT_URL;

export async function askSeferiAssistant(message: string): Promise<string> {
  const prompt = message.trim();
  if (prompt.length < 2 || prompt.length > 2000) throw new Error('Mesaj 2-2000 karakter arasında olmalı.');
  if (!ASSISTANT_ENDPOINT) throw new Error('Yapay zekâ servisi henüz yapılandırılmadı. Güvenli sunucu adresi eklenmeden asistan yanıt üretemez.');
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Asistanı kullanmak için yeniden giriş yapın.');
  const token = await currentUser.getIdToken();
  const response = await fetch(ASSISTANT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ message: prompt }),
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Asistan sunucusu oturum yetkisini doğrulayamadı.' : 'Asistan şu anda yanıt veremiyor.');
  const payload = await response.json() as { answer?: unknown };
  if (typeof payload.answer !== 'string' || !payload.answer.trim()) throw new Error('Asistan sunucusundan geçerli yanıt alınamadı.');
  return payload.answer.trim().slice(0, 6000);
}