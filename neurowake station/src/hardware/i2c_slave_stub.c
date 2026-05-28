#include <stdint.h>
#include "sdkconfig.h"

// Workaround for ESP32-S3 Arduino core link error: undefined reference to i2c_ll_slave_init.
// The I2C slave path is unused in this project, so provide a no-op stub.
#if defined(CONFIG_IDF_TARGET_ESP32S3)

typedef struct i2c_dev_t i2c_dev_t;

void i2c_ll_slave_init(i2c_dev_t *hw) {
  (void)hw;
}

#endif
