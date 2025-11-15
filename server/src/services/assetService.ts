import { ASSETS, type AssetConfig } from '../config/assets';
import { assetOverrideRepository, customAssetRepository } from '../db';
import type { CustomAssetRecord } from '../types';

export interface RuntimeAsset extends AssetConfig {
  active: boolean;
  override?: {
    depositAddress?: string | null;
    active?: boolean;
    updatedAt: string;
  } | null;
}

const mapCustomAsset = (asset: CustomAssetRecord): AssetConfig => ({
  id: asset.id,
  symbol: asset.symbol,
  name: asset.name,
  network: asset.network,
  networkLabel: asset.networkLabel,
  decimals: asset.decimals,
  coingeckoId: asset.coingeckoId,
  minAmount: asset.minAmount,
  serviceFeeBps: asset.serviceFeeBps,
  networkFee: asset.networkFee,
  depositAddress: asset.depositAddress,
  image: asset.image,
  iconScale: asset.iconScale ?? undefined,
  active: asset.active
});

const getAllAssets = (): AssetConfig[] => {
  const customAssets = customAssetRepository.list().map(mapCustomAsset);
  return [...ASSETS, ...customAssets];
};

const applyOverride = (asset: AssetConfig): RuntimeAsset => {
  const override = assetOverrideRepository.findByAssetId(asset.id);
  const baseActive = typeof asset.active === 'boolean' ? asset.active : true;
  return {
    ...asset,
    depositAddress: override?.depositAddress ?? asset.depositAddress,
    active: typeof override?.active === 'boolean' ? override.active : baseActive,
    override: override ?? null
  };
};

export const listRuntimeAssets = (options: { includeInactive?: boolean } = {}): RuntimeAsset[] => {
  const { includeInactive = false } = options;
  return getAllAssets()
    .map(applyOverride)
    .filter(asset => includeInactive || asset.active);
};

export const findRuntimeAssetById = (
  assetId: string,
  options: { includeInactive?: boolean } = {}
): RuntimeAsset | undefined => {
  const asset = getAllAssets().find(item => item.id === assetId);
  if (!asset) return undefined;
  const runtimeAsset = applyOverride(asset);
  if (!runtimeAsset.active && !options.includeInactive) {
    return undefined;
  }
  return runtimeAsset;
};

export const getBaseAssetById = (assetId: string): AssetConfig | undefined => {
  return getAllAssets().find(asset => asset.id === assetId);
};

export const findRuntimeAsset = (
  symbol: string,
  networkLabel?: string | null,
  options: { includeInactive?: boolean } = {}
): RuntimeAsset | undefined => {
  if (!symbol) return undefined;
  const lowerSymbol = symbol.toLowerCase();
  const lowerNetwork = networkLabel?.toLowerCase() ?? null;
  const match = getAllAssets().find(asset => {
    if (asset.symbol.toLowerCase() !== lowerSymbol) {
      return false;
    }
    if (!lowerNetwork) {
      return true;
    }
    return asset.networkLabel.toLowerCase() === lowerNetwork;
  });
  if (!match) {
    return undefined;
  }
  const runtime = applyOverride(match);
  if (!runtime.active && !options.includeInactive) {
    return undefined;
  }
  return runtime;
};
