import type { LiveDriver, TripAssignment, TripRecord, Vehicle } from '../types';

export type AssistantRole = 'driver' | 'manager';

export type FleetAssistantContext = {
  role: AssistantRole;
  userId: string;
  userName: string;
  trips: TripRecord[];
  vehicles: Vehicle[];
  assignments: TripAssignment[];
  liveDrivers: LiveDriver[];
  now?: number;
};

export type AssistantReply = {
  title: string;
  message: string;
  facts: string[];
  scope: string;
};

const number = (value: number, digits = 0) =>
  new Intl.NumberFormat('tr-TR', { maximumFractionDigits: digits }).format(value);

const money = (value: number) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(value);

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Tarih belirtilmemiş';
}

function inCurrentMonth(value: string, now: number) {
  const date = new Date(value);
  const current = new Date(now);
  return Number.isFinite(date.getTime()) && date.getFullYear() === current.getFullYear() && date.getMonth() === current.getMonth();
}

function daysFromNow(value: string, now: number) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return Math.ceil((time - now) / 86_400_000);
}

function dueLabel(days: number | null) {
  if (days === null) return 'Tarih geçersiz';
  if (days < 0) return `${Math.abs(days)} gün gecikmiş`;
  if (days === 0) return 'Bugün';
  if (days === 1) return 'Yarın';
  return `${days} gün kaldı`;
}

export function answerFleetQuestion(question: string, context: FleetAssistantContext): AssistantReply {
  const now = context.now ?? Date.now();
  const isDriver = context.role === 'driver';
  const trips = isDriver ? context.trips.filter((trip) => trip.driverId === context.userId) : context.trips;
  const vehicles = isDriver
    ? context.vehicles.filter((vehicle) => vehicle.driverId === context.userId)
    : context.vehicles;
  const assignments = context.assignments.filter((item) =>
    item.status === 'assigned' && (!isDriver || item.driverId === context.userId),
  );
  const live = context.liveDrivers.filter((item) => !isDriver || item.id === context.userId);
  const monthTrips = trips.filter((trip) => inCurrentMonth(trip.startTime, now));
  const totalKm = monthTrips.reduce((sum, trip) => sum + trip.distanceKm, 0);
  const totalFuel = monthTrips.reduce((sum, trip) => sum + trip.fuelLiters, 0);
  const totalCost = monthTrips.reduce((sum, trip) => sum + trip.fuelCost, 0);
  const avgScore = monthTrips.length
    ? Math.round(monthTrips.reduce((sum, trip) => sum + trip.drivingScore, 0) / monthTrips.length)
    : 0;
  const q = question.toLocaleLowerCase('tr-TR');

  if (/yardım|neler yap|ne sorabil|komut/.test(q)) {
    return {
      title: 'Size nasıl yardımcı olabilirim?',
      message: 'Şu an SEFERÎ içindeki kayıtlı filo verilerini okuyup özetleyebilirim. Harici yapay zekâ servisine veya gerçek zamanlı trafik kaynağına bağlı değilim.',
      facts: isDriver
        ? ['Bu ayki sefer ve kilometre özetin', 'Sürüş puanın ve yakıt giderin', 'Sana atanmış seferler', 'Sana bağlı araç ve bakım tarihleri']
        : ['Filo ve araç durumu', 'Sürücü ve sefer performansı', 'Bu ayki yakıt ve mesafe özeti', 'Atanmış seferler ve GPS bağlantı durumu'],
      scope: 'Yalnızca mevcut oturumun erişebildiği kayıtlar kullanılır.',
    };
  }

  if (/soğuk zincir|sıcaklık|ısı|derece|termometre/.test(q)) {
    const coldTrips = trips.filter((trip) => trip.coldChain);
    const readings = coldTrips.flatMap((trip) => [trip.minTemp, trip.maxTemp].filter((value): value is number => typeof value === 'number' && Number.isFinite(value)));
    return {
      title: 'Soğuk zincir kayıtları',
      message: coldTrips.length ? `${coldTrips.length} soğuk zincir sefer kaydı bulundu.` : 'Erişebildiğim sefer geçmişinde soğuk zincir kaydı bulunamadı.',
      facts: [
        `Sıcaklık bilgisi bulunan sefer: ${coldTrips.filter((trip) => trip.minTemp != null || trip.maxTemp != null).length}`,
        ...(readings.length ? [`Kaydedilmiş aralık: ${number(Math.min(...readings), 1)}°C – ${number(Math.max(...readings), 1)}°C`] : ['Kayıtlı minimum/maksimum sıcaklık değeri yok.']),
      ],
      scope: 'Bunlar sefer sonuna kaydedilmiş değerlerdir; canlı sensör akışı veya anlık alarm değildir.',
    };
  }

  if (/mühür|römork|dorse|kapı|kilit/.test(q)) {
    const sealed = trips.filter((trip) => trip.trailerSealed);
    const missingNumber = sealed.filter((trip) => !trip.sealNo?.trim());
    return {
      title: 'Römork ve mühür kayıtları',
      message: `${trips.length} sefer kaydının ${sealed.length} tanesinde mühürlü durumu işaretlenmiş.`,
      facts: [`Mühürlü işaretlenen: ${sealed.length}`, `Mühür numarası girilmemiş: ${missingNumber.length}`, `Mühürsüz işaretlenen: ${trips.length - sealed.length}`],
      scope: 'Bu bilgiler sürücünün sefer kaydındaki beyanlardır; elektronik kapı sensörü doğrulaması değildir.',
    };
  }

  if (/en iyi sürücü|en başarılı|sürücü sıralama|lider|performans sıral/.test(q) && !isDriver) {
    const leaderboard = new Map<string, { name: string; count: number; score: number }>();
    trips.forEach((trip) => {
      const current = leaderboard.get(trip.driverId) ?? { name: trip.driverName, count: 0, score: 0 };
      leaderboard.set(trip.driverId, { name: current.name, count: current.count + 1, score: current.score + trip.drivingScore });
    });
    const ranked = [...leaderboard.values()].map((item) => ({ ...item, average: Math.round(item.score / item.count) }))
      .sort((a, b) => b.average - a.average).slice(0, 5);
    return {
      title: 'Sürücü performans sıralaması',
      message: ranked.length ? 'Kayıtlı seferlerin ortalama sürüş puanına göre sıralama:' : 'Sıralama için tamamlanmış sefer kaydı yok.',
      facts: ranked.map((item, index) => `${index + 1}. ${item.name} • ${item.average}/100 • ${item.count} sefer`),
      scope: 'Yalnızca kayıtlı tamamlanmış seferler değerlendirilir; tek başına disiplin veya işe alım kararı için kullanılmamalıdır.',
    };
  }

  if (/gecikmiş|geciken|süresi geçmiş|vadesi geçmiş|acil bakım|gecikmiş bakım/.test(q)) {
    const overdue = vehicles.flatMap((vehicle) => ([
      { vehicle, label: 'Bakım', value: vehicle.maintenanceDue },
      { vehicle, label: 'Muayene', value: vehicle.inspectionDue },
      { vehicle, label: 'Sigorta', value: vehicle.insuranceDue },
    ])).map((item) => ({ ...item, days: daysFromNow(item.value, now) }))
      .filter((item) => item.days !== null && item.days < 0)
      .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
    return {
      title: 'Gecikmiş bakım ve belgeler',
      message: overdue.length
        ? `${overdue.length} bakım veya belge tarihi geçmiş kayıt bulundu.`
        : 'Erişebildiğim araçlarda tarihi geçmiş bakım veya belge kaydı görünmüyor.',
      facts: overdue.slice(0, 8).map((item) => `${item.vehicle.plate} • ${item.label}: ${dueLabel(item.days)} (${dateLabel(item.value)})`),
      scope: 'Kontrol, araç kayıtlarına girilmiş tarihlere göre yapılır. Resmî kurum veya servis sorgusu değildir.',
    };
  }

  if (/hasarlı|eksik teslim|teslimat sorunu|teslimat durumu|teslim edilemeyen/.test(q)) {
    const exceptions = trips.filter((trip) => trip.deliveryStatus !== 'delivered');
    const damaged = exceptions.filter((trip) => trip.deliveryStatus === 'damaged');
    const missing = exceptions.filter((trip) => trip.deliveryStatus === 'missing');
    const partial = exceptions.filter((trip) => trip.deliveryStatus === 'partial');
    return {
      title: 'Teslimat istisnaları',
      message: exceptions.length
        ? `${exceptions.length} seferde teslimat durumu "tam teslim" olarak işaretlenmemiş.`
        : 'Erişebildiğim seferlerde teslimat istisnası kaydı bulunamadı.',
      facts: [
        `Hasarlı: ${damaged.length}`,
        `Eksik: ${missing.length}`,
        `Kısmi teslim: ${partial.length}`,
        ...exceptions.slice(0, 4).map((trip) => `${trip.plate} • ${trip.routeFrom} → ${trip.routeTo} • ${trip.deliveryNote?.trim() || 'Açıklama girilmemiş'}`),
      ],
      scope: 'Yalnızca sefer kapatılırken kaydedilen teslimat durumu ve açıklamalar kullanılır.',
    };
  }

  if (/araç durumu|aktif araç|bakımda araç|filo durumu|kaç araç/.test(q)) {
    const active = vehicles.filter((vehicle) => vehicle.status === 'active');
    const idle = vehicles.filter((vehicle) => vehicle.status === 'idle');
    const maintenance = vehicles.filter((vehicle) => vehicle.status === 'maintenance');
    return {
      title: 'Araç ve filo durumu',
      message: `Erişebildiğim kapsamda ${vehicles.length} araç kaydı bulunuyor.`,
      facts: [
        `Aktif: ${active.length}`,
        `Boşta: ${idle.length}`,
        `Bakımda: ${maintenance.length}`,
        ...maintenance.slice(0, 5).map((vehicle) => `${vehicle.plate} • ${vehicle.brand} ${vehicle.model} • bakımda`),
      ],
      scope: isDriver ? 'Yalnızca sana bağlı araç kayıtları gösterilir.' : 'Yalnızca mevcut şirket kapsamındaki araç kayıtları gösterilir.',
    };
  }

  if ((/bugün|bu hafta/.test(q) && /sefer|atama|plan/.test(q)) || /yaklaşan sefer|yaklaşan atama/.test(q)) {
    const horizon = /bugün/.test(q) ? 1 : 7;
    const upcoming = assignments.map((item) => ({ ...item, days: daysFromNow(item.plannedAt, now) }))
      .filter((item) => item.days !== null && item.days >= 0 && item.days < horizon)
      .sort((a, b) => Date.parse(a.plannedAt) - Date.parse(b.plannedAt));
    return {
      title: /bugün/.test(q) ? 'Bugünkü sefer planı' : 'Yaklaşan sefer planı',
      message: upcoming.length
        ? `${upcoming.length} açık atama seçilen zaman aralığında planlanmış.`
        : 'Seçilen zaman aralığında açık sefer ataması bulunamadı.',
      facts: upcoming.slice(0, 8).map((item) => `${item.plate} • ${item.driverName} • ${item.routeFrom} → ${item.routeTo} • ${dateLabel(item.plannedAt)}`),
      scope: 'Yalnızca durumu atanmış olan ve oturumun erişebildiği seferler listelenir.',
    };
  }

  if (/bakım|muayene|sigorta|servis/.test(q)) {
    const reminders = vehicles.flatMap((vehicle) => ([
      { vehicle, label: 'Bakım', value: vehicle.maintenanceDue },
      { vehicle, label: 'Muayene', value: vehicle.inspectionDue },
      { vehicle, label: 'Sigorta', value: vehicle.insuranceDue },
    ])).map((item) => ({ ...item, time: Date.parse(item.value) }))
      .filter((item) => Number.isFinite(item.time))
      .sort((a, b) => a.time - b.time)
      .slice(0, 6);
    return {
      title: 'Bakım ve belge takvimi',
      message: reminders.length ? 'Kayıtlı araç tarihlerine göre en yakın hatırlatmalar:' : 'Erişebildiğim araçlarda geçerli bakım, muayene veya sigorta tarihi bulunamadı.',
      facts: reminders.map((item) => `${item.vehicle.plate} • ${item.label}: ${dateLabel(item.value)}`),
      scope: 'Yalnızca araç kayıtlarında girilmiş tarihler listelenir; harici kurum sorgusu yapılmaz.',
    };
  }

  if (/atanmış|atama|planlı|sıradaki sefer|sonraki sefer/.test(q)) {
    return {
      title: 'Açık sefer atamaları',
      message: assignments.length ? `${assignments.length} adet tamamlanmamış sefer ataması var.` : 'Şu anda görüntüleyebildiğim açık sefer ataması yok.',
      facts: assignments.slice(0, 6).map((item) => `${item.plate} • ${item.driverName} • ${item.routeFrom} → ${item.routeTo} • ${dateLabel(item.plannedAt)}`),
      scope: 'Atamalar mevcut şirket kapsamı ve rol izinleriyle sınırlandırılır.',
    };
  }

  if (/canlı|gps|çevrim|bağlantı|konum/.test(q)) {
    const stale = live.filter((item) => now - item.updatedAt > 90_000);
    const moving = live.filter((item) => item.status === 'driving' || item.status === 'speeding');
    return {
      title: 'Canlı bağlantı özeti',
      message: isDriver
        ? (live[0] ? `Son kayıtlı durum: ${live[0].status === 'speeding' ? 'Hız uyarısı' : live[0].status === 'driving' ? 'Sürüşte' : live[0].status === 'break' ? 'Molada' : 'Hareketsiz'}.` : 'Bu oturum için canlı GPS kaydı bulunamadı.')
        : `${live.length} sürücü konumu listeleniyor; ${moving.length} araç sürüşte/hız uyarısında, ${stale.length} kayıt 90 saniyeden eski.`,
      facts: isDriver
        ? live.slice(0, 1).map((item) => `Son GPS kaydı: ${new Date(item.updatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} • ${number(item.speedKmh)} km/sa`)
        : [`Görüntülenen sürücü: ${live.length}`, `Sürüşte veya hız uyarısında: ${moving.length}`, `90 saniyeden eski GPS kaydı: ${stale.length}`],
      scope: 'GPS kayıtları son bilinen konumdur; eski kayıtlar canlı konum olarak kabul edilmez.',
    };
  }

  if (/puan|performans|sürüş skoru|sürücü skoru/.test(q)) {
    return {
      title: 'Sürüş performansı',
      message: monthTrips.length
        ? `Bu ay ${monthTrips.length} tamamlanmış seferde ortalama sürüş puanı ${avgScore}/100.`
        : 'Bu ay için tamamlanmış sefer kaydı bulunamadı.',
      facts: [`Tamamlanan sefer: ${monthTrips.length}`, `Ortalama puan: ${avgScore}/100`, `Toplam mesafe: ${number(totalKm)} km`],
      scope: isDriver ? 'Yalnızca kendi seferlerin hesaplandı.' : 'Şirket kapsamındaki tamamlanmış seferler hesaplandı.',
    };
  }

  if (/yakıt|mazot|maliyet|harcama|karbon|co2|gider/.test(q)) {
    return {
      title: 'Yakıt ve maliyet özeti',
      message: monthTrips.length
        ? `Bu ay ${number(totalFuel, 1)} litre kayıtlı yakıt ve ${money(totalCost)} yakıt maliyeti bulunuyor.`
        : 'Bu ay için yakıt verisi içeren tamamlanmış sefer bulunamadı.',
      facts: [`Yakıt: ${number(totalFuel, 1)} L`, `Yakıt maliyeti: ${money(totalCost)}`, `Mesafe: ${number(totalKm)} km`, `Kayıtlı CO₂: ${number(monthTrips.reduce((sum, trip) => sum + trip.carbonKg, 0), 1)} kg`],
      scope: 'Rakamlar sefer kayıtlarından gelir; UTTS veya banka verisi değildir.',
    };
  }

  if (/sefer|kilometre|mesafe|kaç km|kaç sefer/.test(q)) {
    const latest = [...trips].sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime))[0];
    return {
      title: 'Sefer özeti',
      message: `Bu ay ${monthTrips.length} tamamlanmış sefer ve ${number(totalKm)} km kayıtlı.`,
      facts: [`Bu ayki sefer: ${monthTrips.length}`, `Bu ayki mesafe: ${number(totalKm)} km`, ...(latest ? [`Son sefer: ${latest.routeFrom} → ${latest.routeTo} • ${dateLabel(latest.endTime)}`] : [])],
      scope: isDriver ? 'Yalnızca kendi sefer geçmişin kullanıldı.' : 'Şirket kapsamındaki sefer geçmişi kullanıldı.',
    };
  }

  const activeVehicles = vehicles.filter((vehicle) => vehicle.status === 'active').length;
  const maintenanceVehicles = vehicles.filter((vehicle) => vehicle.status === 'maintenance').length;
  return {
    title: 'Filo genel görünümü',
    message: `Merhaba ${context.userName}. Sorunu mevcut kayıtlarla eşleştiremedim; aşağıda erişebildiğim kısa özeti bulabilirsin.`,
    facts: [
      `Araç: ${vehicles.length} • Aktif: ${activeVehicles} • Bakımda: ${maintenanceVehicles}`,
      `Bu ay tamamlanan sefer: ${monthTrips.length}`,
      `Bu ay mesafe: ${number(totalKm)} km`,
      `Açık atama: ${assignments.length}`,
    ],
    scope: 'Daha iyi yanıt için bakım, GPS, sefer, performans veya yakıt hakkında soru sorabilirsin.',
  };
}
