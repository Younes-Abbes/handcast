variable "instance_type" {
  description = "2 vCPU and 8 GB: the largest type the free plan allows."
  type        = string
  default     = "m7i-flex.large"
}

variable "nightly_stop" {
  description = "Stop the server every night, so a forgotten one cannot use up the credits."
  type        = bool
  default     = true
}
