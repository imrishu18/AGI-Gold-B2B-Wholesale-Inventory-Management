import { useState } from "react";
import { Image, Pressable, ScrollView, useWindowDimensions, View } from "react-native";

import { AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

export function ProductImageGallery({ images, productName }: { images: string[]; productName: string }) {
  const galleryKey = `${productName}:${images.join("|")}`;
  return <ProductImageGalleryState key={galleryKey} images={images} productName={productName} />;
}

function ProductImageGalleryState({ images, productName }: { images: string[]; productName: string }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(() => new Set());
  const imageWidth = Math.min(width - theme.layout.screenPaddingHorizontal * 2, theme.layout.maxContentWidth);
  const imageHeight = Math.min(Math.round(imageWidth * 0.72), 300);
  const safeImages = images.filter((url) => !failedUrls.has(url));
  const activeIndex = safeImages.length === 0 ? 0 : Math.min(index, safeImages.length - 1);

  if (safeImages.length === 0) {
    return (
      <View
        accessibilityLabel={`${productName} image unavailable`}
        accessibilityRole="image"
        style={{
          alignItems: "center",
          backgroundColor: theme.colors.surfaceMuted,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.md,
          borderWidth: theme.borders.hairline,
          height: imageHeight,
          justifyContent: "center",
          overflow: "hidden",
          width: "100%",
        }}
        testID="product-detail-image-fallback"
      >
        <AppText variant="display" color={theme.colors.textTertiary}>H</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>Image unavailable</AppText>
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <ScrollView
        accessibilityLabel={`${productName} image gallery`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / imageWidth);
          setIndex(Math.max(0, Math.min(next, safeImages.length - 1)));
        }}
        testID="product-detail-image-gallery"
      >
        {safeImages.map((url, imageIndex) => (
          <View
            key={url}
            style={{
              alignItems: "center",
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
              borderRadius: theme.radius.md,
              borderWidth: theme.borders.hairline,
              height: imageHeight,
              justifyContent: "center",
              overflow: "hidden",
              width: imageWidth,
            }}
          >
            <Image
              accessibilityLabel={`${productName} image ${imageIndex + 1} of ${safeImages.length}`}
              accessibilityRole="image"
              source={{ uri: url }}
              onError={() => setFailedUrls((current) => new Set([...current, url]))}
              resizeMode="contain"
              style={{ height: "92%", width: "92%" }}
            />
          </View>
        ))}
      </ScrollView>
      {safeImages.length > 1 ? (
        <View accessibilityLabel={`Product image ${activeIndex + 1} of ${safeImages.length}`} style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.xs, justifyContent: "center" }}>
          {safeImages.map((url, dotIndex) => (
            <Pressable
              accessibilityLabel={`Show product image ${dotIndex + 1}`}
              accessibilityRole="button"
              accessibilityState={{ selected: dotIndex === activeIndex }}
              key={url}
              onPress={() => setIndex(dotIndex)}
              style={{
                alignItems: "center",
                justifyContent: "center",
                minHeight: theme.touchTargets.minimum,
                minWidth: theme.touchTargets.minimum,
              }}
            >
              <View
                style={{
                  backgroundColor: dotIndex === activeIndex ? theme.colors.primary : theme.colors.borderStrong,
                  borderRadius: theme.radius.full,
                  height: 8,
                  width: dotIndex === activeIndex ? 18 : 8,
                }}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
