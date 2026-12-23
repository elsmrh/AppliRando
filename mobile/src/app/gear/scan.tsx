import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Barcode, Camera, CameraOff, Check, Flashlight, FlashlightOff, Lock, Plus, Search, ShieldCheck } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { LoadingState } from '@/components/ui/StateViews';
import { useBarcodeLookup } from '@/hooks/useGearCatalog';
import { normalizeBarcode } from '@/lib/barcode';
import { errorMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { scanHandoff } from '@/lib/scanHandoff';
import { colors, palette } from '@/theme';

type Phase = 'scanning' | 'looking' | 'notfound' | 'error' | 'camera_error';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

/** Cadre de visée centré dans la zone caméra (format paysage : un code-barres est large). */
function viewfinder(w: number, h: number) {
  const vw = Math.min(w - 48, 340);
  const vh = Math.round(vw * 0.55);
  return { vx: Math.round((w - vw) / 2), vy: Math.max(64, Math.round((h - vh) * 0.42)), vw, vh };
}

function Reassurance({ icon: Icon, text }: { icon: typeof Camera; text: string }) {
  return (
    <View className="flex-row items-center gap-3">
      <Icon size={20} color={palette.forest[700]} />
      <Text className="flex-1 text-body text-content-muted">{text}</Text>
    </View>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
        <Text className="text-label tabular-nums text-primary-on">{n}</Text>
      </View>
      <Text className="flex-1 text-body text-content">{text}</Text>
    </View>
  );
}

export default function ScanScreen() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const fromSetup = returnTo === 'setup';
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const lookup = useBarcodeLookup();

  const [phase, setPhase] = useState<Phase>('scanning');
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [laser] = useState(() => new Animated.Value(0));

  // Verrou synchrone : onBarcodeScanned se déclenche plusieurs fois par seconde, et un setState
  // n'est pas assez rapide pour empêcher plusieurs requêtes / navigations pour un même code.
  const locked = useRef(false);

  const reset = useCallback(() => {
    locked.current = false;
    setPhase('scanning');
    setCode(null);
    setMessage(null);
  }, []);

  const resetOnFocus = useCallback(() => {
    reset();
    setTorch(false);
  }, [reset]);

  useFocusEffect(
    useCallback(() => {
      resetOnFocus();
    }, [resetOnFocus]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [getPermission]);

  useEffect(() => {
    if (phase !== 'scanning') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laser, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(laser, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, laser]);

  const onScanned = useCallback(
    ({ data }: { data: string }) => {
      if (locked.current) return;
      const normalized = normalizeBarcode(data);
      if (!normalized) return;
      locked.current = true;
      haptic.success();
      setCode(normalized);
      setPhase('looking');
      lookup.mutate(normalized, {
        onSuccess: (item) => {
          if (item) {
            if (fromSetup) {
              scanHandoff.set({ kind: 'found', item });
              router.back();
            } else {
              router.push({ pathname: '/gear/catalog/[id]', params: { id: item.id } });
            }
          } else {
            setPhase('notfound');
          }
        },
        onError: (e) => {
          haptic.warning();
          setMessage(errorMessage(e));
          setPhase('error');
        },
      });
    },
    [fromSetup, lookup, router],
  );

  // --- permission caméra (Light Mode lumineux) -------------------------------------------------------
  if (!permission) {
    return (
      <Screen insetTop={false}>
        <LoadingState label="Vérification de la caméra…" />
      </Screen>
    );
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain;
    return (
      <Screen scroll insetTop={false} extraTop={8} className="gap-6">
        <View className="items-center gap-4 pt-6">
          <View
            className={`h-24 w-24 items-center justify-center rounded-[32px] border ${
              blocked ? 'border-amber-200 bg-amber-100' : 'border-forest-100 bg-forest-50'
            }`}
          >
            {blocked ? <CameraOff size={44} color={palette.amber[500]} /> : <Camera size={44} color={palette.forest[700]} />}
          </View>
          <Text accessibilityRole="header" className="text-center text-title text-content">
            {blocked ? 'La caméra est désactivée' : 'Scannez en un geste'}
          </Text>
          <Text className="text-center text-body text-content-muted">
            {blocked
              ? "Vous avez refusé l'accès à la caméra. Vous pouvez le réactiver en trois étapes, ou rechercher votre matériel par nom."
              : 'Pour lire les codes-barres de votre matériel, Balise a besoin d’accéder à la caméra.'}
          </Text>
        </View>

        <Card className="gap-4">
          {blocked ? (
            <>
              <Step n={1} text="Ouvrez les réglages de votre téléphone" />
              <Step n={2} text="Choisissez l'application Balise" />
              <Step n={3} text="Activez l'autorisation « Caméra »" />
            </>
          ) : (
            <>
              <Reassurance icon={ShieldCheck} text="Aucune photo ni vidéo n'est enregistrée." />
              <Reassurance icon={Barcode} text="Seuls les codes-barres sont lus, sur l'appareil." />
              <Reassurance icon={Search} text="Sans caméra, la recherche par nom fonctionne aussi." />
            </>
          )}
        </Card>

        <View className="gap-3">
          {blocked ? (
            <Button label="Ouvrir les réglages" onPress={() => void Linking.openSettings()} />
          ) : (
            <Button label="Autoriser la caméra" icon={Camera} onPress={() => void requestPermission()} />
          )}
          <Button
            label="Rechercher par nom"
            variant="secondary"
            icon={Search}
            onPress={() => (fromSetup ? router.back() : router.replace('/gear/search'))}
          />
        </View>
      </Screen>
    );
  }

  // --- scanner immersif + bandeau bas lumineux -------------------------------------------------------
  const r = viewfinder(area.w, area.h);
  const cameraOn = focused && phase !== 'camera_error';

  return (
    <View className="flex-1 bg-mineral-950">
      <View
        className="flex-1 overflow-hidden bg-black"
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {cameraOn ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
            onBarcodeScanned={phase === 'scanning' ? onScanned : undefined}
            onMountError={(e) => {
              setMessage(e.message);
              setPhase('camera_error');
            }}
          />
        ) : null}

        {area.w > 0 ? (
          <>
            <View pointerEvents="none" className="absolute bg-black/65" style={{ top: 0, left: 0, right: 0, height: r.vy }} />
            <View pointerEvents="none" className="absolute bg-black/65" style={{ top: r.vy + r.vh, left: 0, right: 0, bottom: 0 }} />
            <View pointerEvents="none" className="absolute bg-black/65" style={{ top: r.vy, left: 0, width: r.vx, height: r.vh }} />
            <View pointerEvents="none" className="absolute bg-black/65" style={{ top: r.vy, right: 0, width: r.vx, height: r.vh }} />

            <View pointerEvents="none" className="absolute" style={{ top: r.vy, left: r.vx, width: r.vw, height: r.vh }}>
              <View className="absolute left-0 top-0 h-9 w-9 rounded-tl-2xl border-l-4 border-t-4 border-safety-500" />
              <View className="absolute right-0 top-0 h-9 w-9 rounded-tr-2xl border-r-4 border-t-4 border-safety-500" />
              <View className="absolute bottom-0 left-0 h-9 w-9 rounded-bl-2xl border-b-4 border-l-4 border-safety-500" />
              <View className="absolute bottom-0 right-0 h-9 w-9 rounded-br-2xl border-b-4 border-r-4 border-safety-500" />
              {phase === 'scanning' ? (
                <Animated.View
                  style={{
                    position: 'absolute',
                    left: 12,
                    right: 12,
                    height: 2,
                    backgroundColor: palette.safety[500],
                    opacity: 0.9,
                    transform: [{ translateY: laser.interpolate({ inputRange: [0, 1], outputRange: [6, r.vh - 8] }) }],
                  }}
                />
              ) : null}
            </View>

            <View pointerEvents="none" className="absolute left-0 right-0 items-center" style={{ top: Math.max(12, r.vy - 48) }}>
              <View className="rounded-full bg-black/65 px-4 py-2">
                <Text className="text-label text-mineral-50">
                  {phase === 'scanning' ? 'Cadrez le code-barres dans le cadre' : 'Code détecté'}
                </Text>
              </View>
            </View>
          </>
        ) : null}

        {cameraOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torch ? 'Éteindre la torche' : 'Allumer la torche'}
            accessibilityState={{ selected: torch }}
            onPress={() => {
              haptic.tap();
              setTorch((t) => !t);
            }}
            className={`absolute right-4 top-4 h-12 w-12 items-center justify-center rounded-full border ${
              torch ? 'border-safety-500 bg-safety-500' : 'border-white/30 bg-black/60'
            }`}
          >
            {torch ? <Flashlight size={22} color={palette.mineral[50]} /> : <FlashlightOff size={22} color={palette.mineral[50]} />}
          </Pressable>
        ) : null}
      </View>

      {/* Bandeau bas en charte claire */}
      <View
        className="gap-3 rounded-t-3xl border-t border-border bg-surface px-6 pt-5"
        style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
      >
        {phase === 'scanning' ? (
          <>
            <Text className="text-center text-caption text-content-muted">Formats lus : EAN-13, EAN-8, UPC-A, UPC-E</Text>
            <Button
            label="Rechercher par nom"
            variant="secondary"
            icon={Search}
            onPress={() => (fromSetup ? router.back() : router.replace('/gear/search'))}
          />
          </>
        ) : null}

        {phase === 'looking' ? (
          <View accessibilityLiveRegion="polite" className="min-h-[72px] flex-row items-center justify-center gap-3">
            <ActivityIndicator color={colors.primary} />
            <Text className="text-body text-content">
              Recherche du code <Text className="font-bold tabular-nums">{code}</Text>…
            </Text>
          </View>
        ) : null}

        {phase === 'notfound' ? (
          fromSetup ? (
            <>
              <Card tone="raised" className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Barcode size={20} color={colors.primary} />
                  <Text accessibilityLiveRegion="polite" className="text-heading tabular-nums text-content">
                    Code {code} retenu
                  </Text>
                </View>
                <Text className="text-body text-content-muted">
                  Ce sac n'est pas encore au catalogue : complétez son nom et son poids à l'écran suivant.
                </Text>
              </Card>
              <Button
                label="Utiliser ce code pour mon sac"
                icon={Check}
                onPress={() => {
                  scanHandoff.set({ kind: 'unknown', barcode: code ?? '' });
                  router.back();
                }}
              />
              <Button label="Scanner à nouveau" variant="secondary" size="sm" onPress={reset} />
            </>
          ) : (
            <>
              <Card tone="raised" className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Barcode size={20} color={colors.primary} />
                  <Text accessibilityLiveRegion="polite" className="text-heading tabular-nums text-content">
                    Code {code} inconnu
                  </Text>
                </View>
                <Text className="text-body text-content-muted">Ce produit n'est pas encore au catalogue. Vous pouvez proposer sa fiche.</Text>
              </Card>
              <Button
                label="Proposer cette fiche"
                icon={Plus}
                onPress={() => router.push({ pathname: '/gear/new', params: { barcode: code ?? '', mode: 'catalog' } })}
              />
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Button label="Scanner à nouveau" variant="secondary" size="sm" onPress={reset} />
                </View>
                <View className="flex-1">
                  <Button
                    label="Casier seul"
                    variant="secondary"
                    size="sm"
                    icon={Lock}
                    onPress={() => router.push({ pathname: '/gear/new', params: { mode: 'private' } })}
                  />
                </View>
              </View>
            </>
          )
        ) : null}

        {phase === 'error' ? (
          <>
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
              <Text className="text-body text-danger-600">{message}</Text>
            </View>
            <Button label="Réessayer" onPress={reset} />
          </>
        ) : null}

        {phase === 'camera_error' ? (
          <>
            <View accessibilityLiveRegion="polite" className="rounded-field border border-danger-200 bg-danger-100 px-4 py-3">
              <Text className="text-body text-danger-600">
                Impossible de démarrer la caméra{message ? ` : ${message}` : '.'}
              </Text>
            </View>
            <Button
              label="Rechercher par nom"
              icon={Search}
              onPress={() => (fromSetup ? router.back() : router.replace('/gear/search'))}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}
