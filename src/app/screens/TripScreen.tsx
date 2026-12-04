import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import RiskCard from "../components/RiskCard";
import SpeedCard from "../components/SpeedCard";

import {
  SensorState,
  startSensors,
  stopSensors,
} from "../../services/sensors";
import { saveTrip } from "../../services/trips";

import {
  DrivingEvent,
  calculateDrivingScore,
  getRiskLevel,
} from "../../services/risk";

type Stage =
  | "beforePhoto"
  | "driving"
  | "afterPhoto"
  | "saving";

type Props = {
  userId: string;
  onFinish?: () => void;
  onCancel?: () => void;
};

const SPEED_LIMIT_KMH = 120;

// Olayların tekrar tekrar yazılmasını engellemek için cooldown.
const BRAKE_COOLDOWN = 5000;
const ACCELERATION_COOLDOWN = 5000;
const TURN_COOLDOWN = 4000;
const COLLISION_COOLDOWN = 15000;

export default function TripScreen({
  userId,
  onFinish,
  onCancel,
}: Props) {
  const [stage, setStage] =
    useState<Stage>("beforePhoto");

  const [cameraPermission, requestCameraPermission] =
    useCameraPermissions();

  const [speed, setSpeed] = useState(0);
  const [maxSpeed, setMaxSpeed] = useState(0);

  const [distanceKm, setDistanceKm] = useState(0);

  const [elapsedSeconds, setElapsedSeconds] =
    useState(0);

  const [riskScore, setRiskScore] =
    useState(100);

  const [events, setEvents] =
    useState<DrivingEvent[]>([]);

  const [sensorAcceleration, setSensorAcceleration] =
    useState(0);

  const [sensorRotation, setSensorRotation] =
    useState(0);

  const [saving, setSaving] =
    useState(false);

  const [preTripPhoto, setPreTripPhoto] =
    useState<string | undefined>();

  const [postTripPhoto, setPostTripPhoto] =
    useState<string | undefined>();

  const locationSubscription =
    useRef<Location.LocationSubscription | null>(null);

  const startTimeRef =
    useRef<number | null>(null);

  const previousLocationRef =
    useRef<Location.LocationObject | null>(null);

  const previousSpeedRef =
    useRef(0);

  const eventsRef =
    useRef<DrivingEvent[]>([]);

  const lastBrakeRef =
    useRef(0);

  const lastAccelerationRef =
    useRef(0);

  const lastTurnRef =
    useRef(0);

  const lastCollisionRef =
    useRef(0);

  const longDriveAddedRef =
    useRef(false);

  const speedRef =
    useRef(0);

  const maxSpeedRef =
    useRef(0);

  const distanceRef =
    useRef(0);

  // ------------------------------------------------
  // Kamera izni
  // ------------------------------------------------

  useEffect(() => {
    if (!cameraPermission) {
      requestCameraPermission();
    }
  }, [
    cameraPermission,
    requestCameraPermission,
  ]);

  // ------------------------------------------------
  // Sayaç
  // ------------------------------------------------

  useEffect(() => {
    if (stage !== "driving") {
      return;
    }

    const timer = setInterval(() => {
      if (!startTimeRef.current) {
        return;
      }

      const seconds = Math.floor(
        (Date.now() - startTimeRef.current) /
          1000
      );

      setElapsedSeconds(seconds);

      // 3 saatten sonra yalnızca bir kere uzun sürüş olayı.
      if (
        seconds >= 180 * 60 &&
        !longDriveAddedRef.current
      ) {
        longDriveAddedRef.current = true;

        addEvent({
          type: "long_drive",
          severity: 2,
          value: seconds / 60,
        });
      }
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [stage]);

  // ------------------------------------------------
  // Sensörler
  // ------------------------------------------------

  useEffect(() => {
    if (stage !== "driving") {
      return;
    }

    startSensors(handleSensorUpdate);

    return () => {
      stopSensors();
    };
  }, [stage]);

  // ------------------------------------------------
  // Sensör verilerini işleme
  // ------------------------------------------------

  function handleSensorUpdate(
    sensor: SensorState
  ) {
    const acceleration =
      sensor.acceleration;

    const rotation =
      sensor.rotation;

    if (acceleration) {
      const magnitude = Math.sqrt(
        acceleration.x * acceleration.x +
          acceleration.y * acceleration.y +
          acceleration.z * acceleration.z
      );

      setSensorAcceleration(magnitude);

      /*
       * Accelerometer yaklaşık 1g yerçekimi görür.
       * Bu nedenle dinamik ivmeyi kabaca
       * 1g'den sapma olarak değerlendiriyoruz.
       */
      const dynamicAcceleration =
        Math.abs(magnitude - 1);

      /*
       * Çok yüksek ani ivme varsa
       * olası çarpışma olarak işaretliyoruz.
       *
       * Bu "kesin kaza" değildir.
       * Sadece sensör tabanlı şüpheli olaydır.
       */
      if (dynamicAcceleration > 2.5) {
        const now = Date.now();

        if (
          now - lastCollisionRef.current >
          COLLISION_COOLDOWN
        ) {
          lastCollisionRef.current = now;

          addEvent({
            type: "collision_suspected",
            severity: 10,
            value: dynamicAcceleration,
          });
        }
      }
    }

    if (rotation) {
      const rotationMagnitude =
        Math.sqrt(
          rotation.x * rotation.x +
            rotation.y * rotation.y +
            rotation.z * rotation.z
        );

      setSensorRotation(
        rotationMagnitude
      );

      /*
       * Jiroskop yüksek dönme hareketi
       * algılarsa olası sert dönüş.
       */
      if (rotationMagnitude > 2.5) {
        const now = Date.now();

        if (
          now - lastTurnRef.current >
          TURN_COOLDOWN
        ) {
          lastTurnRef.current = now;

          addEvent({
            type: "hard_turn",
            severity: 2,
            value: rotationMagnitude,
          });
        }
      }
    }
  }

  // ------------------------------------------------
  // Olay ekleme
  // ------------------------------------------------

  function addEvent(
    event: Omit<
      DrivingEvent,
      "timestamp"
    >
  ) {
    const completeEvent: DrivingEvent = {
      ...event,
      timestamp: Date.now(),
    };

    eventsRef.current = [
      ...eventsRef.current,
      completeEvent,
    ];

    setEvents([
      ...eventsRef.current,
    ]);

    const newScore =
      calculateDrivingScore(
        eventsRef.current
      );

    setRiskScore(newScore);
  }

  // ------------------------------------------------
  // GPS başlat
  // ------------------------------------------------

  async function startLocationTracking() {
    const { status } =
      await Location.requestForegroundPermissionsAsync();

    if (status !== "granted") {
      Alert.alert(
        "Konum izni gerekli",
        "Sefer sırasında hız, mesafe ve sürüş analizi için konum izni gerekiyor."
      );

      return false;
    }

    locationSubscription.current =
      await Location.watchPositionAsync(
        {
          accuracy:
            Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 5,
        },
        handleLocationUpdate
      );

    return true;
  }

  // ------------------------------------------------
  // GPS güncellemesi
  // ------------------------------------------------

  function handleLocationUpdate(
    location: Location.LocationObject
  ) {
    const coords = location.coords;

    let currentSpeed = 0;

    if (
      typeof coords.speed === "number" &&
      coords.speed >= 0
    ) {
      currentSpeed =
        coords.speed * 3.6;
    }

    // GPS bazen küçük negatif/bozuk değerler
    // gönderebilir.
    if (
      !Number.isFinite(currentSpeed) ||
      currentSpeed < 0
    ) {
      currentSpeed = 0;
    }

    setSpeed(currentSpeed);

    speedRef.current = currentSpeed;

    if (
      currentSpeed >
      maxSpeedRef.current
    ) {
      maxSpeedRef.current =
        currentSpeed;

      setMaxSpeed(currentSpeed);
    }

    // ----------------------------------------------
    // Mesafe
    // ----------------------------------------------

    const previous =
      previousLocationRef.current;

    if (previous) {
      const distance =
        calculateDistanceKm(
          previous.coords.latitude,
          previous.coords.longitude,
          coords.latitude,
          coords.longitude
        );

      /*
       * GPS sıçramalarını filtrelemek için
       * aşırı büyük tekil mesafeleri almıyoruz.
       */
      if (
        distance >= 0 &&
        distance < 1
      ) {
        distanceRef.current +=
          distance;

        setDistanceKm(
          distanceRef.current
        );
      }
    }

    previousLocationRef.current =
      location;

    // ----------------------------------------------
    // Hız değişimi
    // ----------------------------------------------

    const previousSpeed =
      previousSpeedRef.current;

    const speedDifference =
      currentSpeed - previousSpeed;

    const now = Date.now();

    /*
     * Sert fren
     */
    if (
      speedDifference < -18 &&
      Math.abs(speedDifference) < 100 &&
      now - lastBrakeRef.current >
        BRAKE_COOLDOWN
    ) {
      lastBrakeRef.current = now;

      addEvent({
        type: "hard_brake",
        severity: 2,
        value: Math.abs(
          speedDifference
        ),
        latitude:
          coords.latitude,
        longitude:
          coords.longitude,
      });
    }

    /*
     * Sert hızlanma
     */
    if (
      speedDifference > 18 &&
      speedDifference < 100 &&
      now -
        lastAccelerationRef.current >
        ACCELERATION_COOLDOWN
    ) {
      lastAccelerationRef.current =
        now;

      addEvent({
        type: "hard_acceleration",
        severity: 1,
        value: speedDifference,
        latitude:
          coords.latitude,
        longitude:
          coords.longitude,
      });
    }

    /*
     * Şimdilik genel bir hız eşiği.
     *
     * İleride yolun gerçek hız limiti
     * harita/veri kaynağından alınacak.
     */
    if (
      currentSpeed >
        SPEED_LIMIT_KMH &&
      previousSpeed <=
        SPEED_LIMIT_KMH
    ) {
      addEvent({
        type: "speeding",
        severity: 3,
        value: currentSpeed,
        latitude:
          coords.latitude,
        longitude:
          coords.longitude,
      });
    }

    previousSpeedRef.current =
      currentSpeed;
  }

  // ------------------------------------------------
  // Fotoğraf çek
  // ------------------------------------------------

  async function takePhoto() {
    if (!cameraPermission?.granted) {
      const permission =
        await requestCameraPermission();

      if (!permission.granted) {
        Alert.alert(
          "Kamera izni gerekli",
          "Sefer fotoğrafı çekebilmek için kamera izni vermelisin."
        );

        return;
      }
    }

    // Kamera component'i zaten ekranda.
    // Fotoğraf çekme işlemi CameraView ref
    // üzerinden yapılacak.
    if (!cameraRef.current) {
      Alert.alert(
        "Kamera hazır değil",
        "Kamera birazdan hazır olacak. Tekrar dene."
      );

      return;
    }

    try {
      const photo =
        await cameraRef.current.takePictureAsync(
          {
            quality: 0.7,
          }
        );

      if (!photo?.uri) {
        return;
      }

      if (
        stage === "beforePhoto"
      ) {
        setPreTripPhoto(
          photo.uri
        );

        await beginTrip();
      } else if (
        stage === "afterPhoto"
      ) {
        setPostTripPhoto(
          photo.uri
        );

        await saveCurrentTrip(
          photo.uri
        );
      }
    } catch (error) {
      console.log(
        "Fotoğraf hatası:",
        error
      );

      Alert.alert(
        "Fotoğraf alınamadı",
        "Kameradan fotoğraf alınırken bir hata oluştu."
      );
    }
  }

  const cameraRef =
    useRef<CameraView | null>(
      null
    );

  // ------------------------------------------------
  // Seferi başlat
  // ------------------------------------------------

  async function beginTrip() {
    const locationStarted =
      await startLocationTracking();

    if (!locationStarted) {
      return;
    }

    startTimeRef.current =
      Date.now();

    previousLocationRef.current =
      null;

    previousSpeedRef.current =
      0;

    maxSpeedRef.current = 0;

    distanceRef.current = 0;

    eventsRef.current = [];

    longDriveAddedRef.current =
      false;

    setSpeed(0);
    setMaxSpeed(0);
    setDistanceKm(0);
    setElapsedSeconds(0);
    setRiskScore(100);
    setEvents([]);

    setStage("driving");
  }

  // ------------------------------------------------
  // Seferi bitir
  // ------------------------------------------------

  function finishTrip() {
    locationSubscription.current?.remove();

    locationSubscription.current =
      null;

    stopSensors();

    setStage("afterPhoto");
  }

  // ------------------------------------------------
  // Seferi kaydet
  // ------------------------------------------------

  async function saveCurrentTrip(
    finalPostPhoto: string
  ) {
    if (!startTimeRef.current) {
      return;
    }

    setSaving(true);
    setStage("saving");

    try {
      const endTime =
        Date.now();

      const durationSeconds =
        Math.floor(
          (endTime -
            startTimeRef.current) /
            1000
        );

      const averageSpeedKmh =
        durationSeconds > 0
          ? distanceRef.current /
              (durationSeconds / 3600)
          : 0;

      const finalEvents =
        eventsRef.current;

      const finalScore =
        calculateDrivingScore(
          finalEvents
        );

      const riskLevel =
        getRiskLevel(
          finalScore
        );

      const hardBrakes =
        finalEvents.filter(
          (event) =>
            event.type ===
            "hard_brake"
        ).length;

      const hardAccelerations =
        finalEvents.filter(
          (event) =>
            event.type ===
            "hard_acceleration"
        ).length;

      const hardTurns =
        finalEvents.filter(
          (event) =>
            event.type ===
            "hard_turn"
        ).length;

      const collisionSuspected =
        finalEvents.filter(
          (event) =>
            event.type ===
            "collision_suspected"
        ).length;

      await saveTrip({
        userId,

        startTime:
          new Date(
            startTimeRef.current
          ).toISOString(),

        endTime:
          new Date(
            endTime
          ).toISOString(),

        durationSeconds,

        distanceKm:
          Number(
            distanceRef.current.toFixed(
              2
            )
          ),

        averageSpeedKmh:
          Number(
            averageSpeedKmh.toFixed(
              1
            )
          ),

        maxSpeedKmh:
          Number(
            maxSpeedRef.current.toFixed(
              1
            )
          ),

        preTripPhoto,

        postTripPhoto:
          finalPostPhoto,

        drivingScore:
          finalScore,

        riskLevel,

        riskEvents:
          finalEvents,

        hardBrakes,

        hardAccelerations,

        hardTurns,

        collisionSuspected,
      });

      Alert.alert(
        "Sefer tamamlandı",
        `Sürüş skorun: ${finalScore}/100\n\n${hardBrakes} sert fren\n${hardAccelerations} sert hızlanma\n${hardTurns} sert dönüş\n${collisionSuspected} olası çarpışma`,
        [
          {
            text: "Tamam",
            onPress: () => {
              onFinish?.();
            },
          },
        ]
      );
    } catch (error) {
      console.log(
        "Sefer kaydetme hatası:",
        error
      );

      Alert.alert(
        "Kayıt başarısız",
        "Sefer tamamlandı ancak veritabanına kaydedilemedi. İnternet bağlantısını kontrol edip tekrar deneyebilirsin."
      );

      setStage("driving");
    } finally {
      setSaving(false);
    }
  }

  // ------------------------------------------------
  // İptal
  // ------------------------------------------------

  function cancelTrip() {
    locationSubscription.current?.remove();

    locationSubscription.current =
      null;

    stopSensors();

    Alert.alert(
      "Sefer iptal edilsin mi?",
      "Bu sefer kaydedilmeyecek.",
      [
        {
          text: "Vazgeç",
          style: "cancel",
        },
        {
          text: "İptal Et",
          style: "destructive",
          onPress: () => {
            onCancel?.();
          },
        },
      ]
    );
  }

  // ------------------------------------------------
  // Cleanup
  // ------------------------------------------------

  useEffect(() => {
    return () => {
      locationSubscription.current?.remove();

      locationSubscription.current =
        null;

      stopSensors();
    };
  }, []);

  // ------------------------------------------------
  // Yardımcı fonksiyonlar
  // ------------------------------------------------

  function formatTime(
    totalSeconds: number
  ) {
    const hours = Math.floor(
      totalSeconds / 3600
    );

    const minutes = Math.floor(
      (totalSeconds % 3600) / 60
    );

    const seconds =
      totalSeconds % 60;

    if (hours > 0) {
      return `${String(
        hours
      ).padStart(2, "0")}:${String(
        minutes
      ).padStart(2, "0")}:${String(
        seconds
      ).padStart(2, "0")}`;
    }

    return `${String(
      minutes
    ).padStart(2, "0")}:${String(
      seconds
    ).padStart(2, "0")}`;
  }

  function calculateDistanceKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ) {
    const R = 6371;

    const dLat =
      ((lat2 - lat1) *
        Math.PI) /
      180;

    const dLon =
      ((lon2 - lon1) *
        Math.PI) /
      180;

    const a =
      Math.sin(dLat / 2) *
        Math.sin(dLat / 2) +
      Math.cos(
        (lat1 * Math.PI) /
          180
      ) *
        Math.cos(
          (lat2 * Math.PI) /
            180
        ) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c =
      2 *
      Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
      );

    return R * c;
  }

  // ------------------------------------------------
  // KAMERA
  // ------------------------------------------------

  if (
    stage === "beforePhoto" ||
    stage === "afterPhoto"
  ) {
    return (
      <SafeAreaView style={styles.cameraContainer}>
        <View style={styles.cameraContainer}>
          <CameraView
            style={styles.camera}
            facing="back"
            ref={cameraRef}
          />

          <View style={styles.cameraOverlay}>
            <View style={styles.cameraTop}>
              <Text style={styles.cameraTitle}>
                {stage === "beforePhoto"
                  ? "SEFER ÖNCESİ"
                  : "SEFER SONRASI"}
              </Text>

              <Text style={styles.cameraSubtitle}>
                Araç fotoğrafını çek
              </Text>
            </View>

            <View style={styles.cameraBottom}>
              <Text style={styles.cameraDescription}>
                {stage === "beforePhoto"
                  ? "Sefer başlamadan önce aracın mevcut durumunu belgeleyelim."
                  : "Sefer bittikten sonra aracın son durumunu belgeleyelim."}
              </Text>

              <TouchableOpacity
                style={styles.captureButton}
                onPress={takePhoto}
              >
                <View style={styles.captureInner} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cameraCancel}
                onPress={
                  stage === "afterPhoto"
                    ? () => {
                        setStage("driving");
                      }
                    : cancelTrip
                }
              >
                <Text style={styles.cameraCancelText}>
                  {stage === "afterPhoto"
                    ? "GERİ DÖN"
                    : "İPTAL"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------
  // KAYDEDİLİYOR
  // ------------------------------------------------

  if (stage === "saving") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.savingContainer}>
          <Text style={styles.savingIcon}>✓</Text>

          <Text style={styles.savingTitle}>
            Sefer Kaydediliyor
          </Text>

          <Text style={styles.savingText}>
            Sürüş verilerin ve risk analizin Firebase&apos;e
            kaydediliyor...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ------------------------------------------------
  // AKTİF SEFER
  // ------------------------------------------------

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>
              SEFERÎ
            </Text>

            <Text style={styles.title}>
              Aktif Sefer
            </Text>
          </View>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={cancelTrip}
          >
            <Text style={styles.cancelButtonText}>
              İPTAL
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.timerCard}>
          <Text style={styles.timerLabel}>
            SEFER SÜRESİ
          </Text>

          <Text style={styles.timer}>
            {formatDuration(elapsedSeconds)}
          </Text>

          <Text style={styles.timerStatus}>
            Sürüş devam ediyor
          </Text>
        </View>

        <SpeedCard
          speed={speed}
          maxSpeed={maxSpeed}
        />

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>
              MESAFE
            </Text>

            <Text style={styles.statValue}>
              {distanceKm.toFixed(1)}
            </Text>

            <Text style={styles.statUnit}>
              km
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>
              ORT. HIZ
            </Text>

            <Text style={styles.statValue}>
              {elapsedSeconds > 0
                ? (
                    distanceKm /
                    (elapsedSeconds / 3600)
                  ).toFixed(0)
                : "0"}
            </Text>

            <Text style={styles.statUnit}>
              km/h
            </Text>
          </View>
        </View>

        <RiskCard
          score={riskScore}
          eventCount={events.length}
        />

        <View style={styles.eventCard}>
          <Text style={styles.eventTitle}>
            SÜRÜŞ ANALİZİ
          </Text>

          <View style={styles.eventRow}>
            <Text style={styles.eventIcon}>🛑</Text>

            <Text style={styles.eventName}>
              Sert fren
            </Text>

            <Text style={styles.eventValue}>
              {
                events.filter(
                  (event) =>
                    event.type === "hard_brake"
                ).length
              }
            </Text>
          </View>

          <View style={styles.eventRow}>
            <Text style={styles.eventIcon}>⚡</Text>

            <Text style={styles.eventName}>
              Sert hızlanma
            </Text>

            <Text style={styles.eventValue}>
              {
                events.filter(
                  (event) =>
                    event.type === "hard_acceleration"
                ).length
              }
            </Text>
          </View>

          <View style={styles.eventRow}>
            <Text style={styles.eventIcon}>↪️</Text>

            <Text style={styles.eventName}>
              Sert dönüş
            </Text>

            <Text style={styles.eventValue}>
              {
                events.filter(
                  (event) =>
                    event.type === "hard_turn"
                ).length
              }
            </Text>
          </View>

          <View style={styles.eventRow}>
            <Text style={styles.eventIcon}>⚠️</Text>

            <Text style={styles.eventName}>
              Hız ihlali
            </Text>

            <Text style={styles.eventValue}>
              {
                events.filter(
                  (event) =>
                    event.type === "speeding"
                ).length
              }
            </Text>
          </View>

          <View style={styles.eventRow}>
            <Text style={styles.eventIcon}>💥</Text>

            <Text style={styles.eventName}>
              Olası çarpışma
            </Text>

            <Text style={styles.eventValue}>
              {
                events.filter(
                  (event) =>
                    event.type ===
                    "collision_suspected"
                ).length
              }
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.finishButton}
          onPress={finishTrip}
        >
          <Text style={styles.finishButtonText}>
            SEFERİ BİTİR
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          SEFERÎ • Güvenli sürüş analizi
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ------------------------------------------------
// YARDIMCI FONKSİYON
// ------------------------------------------------

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);

  const minutes = Math.floor(
    (seconds % 3600) / 60
  );

  const secs = seconds % 60;

  return [
    hours.toString().padStart(2, "0"),
    minutes.toString().padStart(2, "0"),
    secs.toString().padStart(2, "0"),
  ].join(":");
}

// ------------------------------------------------
// STYLES
// ------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#020617",
  },

  cameraContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },

  camera: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },

  content: {
    padding: 20,
    paddingBottom: 40,
  },

  brand: {
    color: "#67e8f9",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 3,
  },

  title: {
    color: "#ffffff",
    fontSize: 30,
    fontWeight: "900",
    marginTop: 4,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },

  cancelButton: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.25)",
  },

  cancelButtonText: {
    color: "#f87171",
    fontSize: 11,
    fontWeight: "900",
  },

  cameraOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "space-between",
    padding: 24,
    backgroundColor: "rgba(0,0,0,0.15)",
  },

  cameraTop: {
    marginTop: 20,
  },

  cameraTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900",
  },

  cameraSubtitle: {
    color: "#cbd5e1",
    fontSize: 13,
    marginTop: 4,
  },

  cameraBottom: {
    alignItems: "center",
  },

  cameraDescription: {
    color: "#ffffff",
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 22,
  },

  captureButton: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 5,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  captureInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#ffffff",
  },

  cameraCancel: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },

  cameraCancelText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },

  timerCard: {
    backgroundColor: "rgba(15,23,42,0.78)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(103,232,249,0.18)",
    padding: 24,
    alignItems: "center",
    marginBottom: 14,
  },

  timerLabel: {
    color: "#67e8f9",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },

  timer: {
    color: "#ffffff",
    fontSize: 44,
    fontWeight: "900",
    marginTop: 8,
  },

  timerStatus: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 4,
  },

  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },

  statCard: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.78)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(103,232,249,0.14)",
    padding: 18,
  },

  statLabel: {
    color: "#67e8f9",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  statValue: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    marginTop: 6,
  },

  statUnit: {
    color: "#64748b",
    fontSize: 11,
    marginTop: 2,
  },

  eventCard: {
    backgroundColor: "rgba(15,23,42,0.78)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(103,232,249,0.14)",
    padding: 20,
    marginBottom: 18,
  },

  eventTitle: {
    color: "#67e8f9",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginBottom: 12,
  },

  eventRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(148,163,184,0.08)",
  },

  eventIcon: {
    width: 30,
    fontSize: 16,
  },

  eventName: {
    flex: 1,
    color: "#cbd5e1",
    fontSize: 13,
    fontWeight: "700",
  },

  eventValue: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900",
  },

  finishButton: {
    height: 58,
    borderRadius: 18,
    backgroundColor: "#22d3ee",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  finishButtonText: {
    color: "#020617",
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1,
  },

  footerText: {
    textAlign: "center",
    color: "#475569",
    fontSize: 10,
    fontWeight: "700",
  },

  savingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
  },

  savingIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(34,211,238,0.12)",
    borderWidth: 1,
    borderColor: "rgba(34,211,238,0.3)",
    color: "#22d3ee",
    fontSize: 42,
    textAlign: "center",
    textAlignVertical: "center",
    marginBottom: 20,
  },

  savingTitle: {
    color: "#ffffff",
    fontSize: 26,
    fontWeight: "900",
  },

  savingText: {
    color: "#64748b",
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },
});
