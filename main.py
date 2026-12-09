import glob
import os


def _read_text(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return None


def _is_ac_online():
    for ps in sorted(glob.glob("/sys/class/power_supply/*")):
        if _read_text(os.path.join(ps, "type")) == "Mains":
            val = _read_text(os.path.join(ps, "online"))
            if val is not None:
                return val == "1"
    return None


def _find_pd_inputs():
    for hwmon in sorted(glob.glob("/sys/class/hwmon/hwmon*")):
        if _read_text(os.path.join(hwmon, "name")) != "steamdeck_hwmon":
            continue
        v_path = None
        c_path = None
        for lbl_path in sorted(glob.glob(os.path.join(hwmon, "*_label"))):
            label = (_read_text(lbl_path) or "").lower()
            input_path = lbl_path[: -len("_label")] + "_input"
            if not os.path.exists(input_path):
                continue
            if "pd contract voltage" in label:
                v_path = input_path
            elif "pd contract current" in label:
                c_path = input_path
        if v_path is None and os.path.exists(os.path.join(hwmon, "in0_input")):
            v_path = os.path.join(hwmon, "in0_input")
        if c_path is None and os.path.exists(os.path.join(hwmon, "curr1_input")):
            c_path = os.path.join(hwmon, "curr1_input")
        if v_path and c_path:
            return v_path, c_path
    return None, None


class Plugin:
    async def _main(self):
        pass

    async def _unload(self):
        pass

    async def get_pd_info(self):
        online = _is_ac_online()
        v_path, c_path = _find_pd_inputs()
        if not v_path or not c_path:
            return {"supported": False, "online": online}
        if online is False:
            return {
                "supported": True,
                "online": False,
                "voltage_v": 0.0,
                "current_a": 0.0,
                "watts": 0.0,
            }
        v_raw = _read_text(v_path)
        c_raw = _read_text(c_path)
        if v_raw is None or c_raw is None:
            return {"supported": False, "online": online}
        try:
            voltage_v = int(v_raw) / 1000.0
            current_a = int(c_raw) / 1000.0
        except ValueError:
            return {"supported": False, "online": online}
        return {
            "supported": True,
            "online": True if online is None else online,
            "voltage_v": round(voltage_v, 2),
            "current_a": round(current_a, 2),
            "watts": round(voltage_v * current_a, 2),
        }
