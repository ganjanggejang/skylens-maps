using System;
using System.Collections.Generic;
using Colossal;
using Colossal.IO.AssetDatabase;
using Game.Modding;
using Game.Settings;

namespace CityMap
{
    // Simplified Chinese (zh-HANS) strings, translated from the en-US source.
    public sealed class CityMapLocaleZH : IDictionarySource
    {
        private readonly CityMapSetting _setting;
        public CityMapLocaleZH(CityMapSetting setting) { _setting = setting; }

        public IEnumerable<KeyValuePair<string, string>> ReadEntries(
            IList<IDictionaryEntryError> errors, Dictionary<string, int> indexCounts)
        {
            return new Dictionary<string, string>
            {
                { _setting.GetSettingsLocaleID(), "SKYLENS 地图" },
                { _setting.GetOptionTabLocaleID(CityMapSetting.Section), "主要" },
                { _setting.GetOptionGroupLocaleID(CityMapSetting.Group), "导出" },
                { _setting.GetOptionLabelLocaleID(nameof(CityMapSetting.ExportButton)), "启动 SKYLENS 地图" },
                { _setting.GetOptionDescLocaleID(nameof(CityMapSetting.ExportButton)), "导出当前城市并在浏览器中打开 Skylens 地图。" },
                { _setting.GetOptionLabelLocaleID(nameof(CityMapSetting.ReopenButton)), "重新打开地图" },
                { _setting.GetOptionDescLocaleID(nameof(CityMapSetting.ReopenButton)), "直接打开当前城市最近一次导出的地图，不重新导出。" },
                { _setting.GetOptionLabelLocaleID(nameof(CityMapSetting.Status)), "状态" }
            };
        }

        public void Unload() { }
    }
}
